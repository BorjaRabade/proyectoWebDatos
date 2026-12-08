from typing import List, Literal

from fastapi import APIRouter, Depends, HTTPException
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, Field, field_validator

import config
from dependencies import get_db, get_es, require_user
from services import assistant, budget, llm
from services.rate_limit import SlidingWindowLimiter

router = APIRouter()
assistant_limiter = SlidingWindowLimiter(config.ASSISTANT_RATE_LIMIT_PER_MINUTE)


class WishlistItem(BaseModel):
    game_id: str = Field(pattern=r"^[a-z0-9][a-z0-9_-]{0,254}$")
    priority: int = Field(ge=0)


class BudgetRequest(BaseModel):
    budget: float = Field(gt=0, le=5000)
    currency: Literal["EUR", "USD", "GBP"] = "EUR"
    country: str = Field(default="ES", pattern=r"^[A-Za-z]{2}$")
    items: List[WishlistItem] = Field(min_length=1, max_length=50)


@router.post("/budget-optimizer", summary="Mejor combinación de juegos de la wishlist que cabe en el presupuesto")
def budget_optimizer(body: BudgetRequest, db=Depends(get_db), es=Depends(get_es)):
    return budget.optimize_wishlist(db, es, body.budget, body.currency, body.country,
                                    [(item.game_id, item.priority) for item in body.items])


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=2000)


class AssistantRequest(BaseModel):
    messages: List[ChatMessage] = Field(min_length=1, max_length=20,
                                        description="Conversación hasta ahora; el último mensaje es la pregunta")

    @field_validator("messages")
    @classmethod
    def last_message_from_user(cls, messages: List[ChatMessage]) -> List[ChatMessage]:
        if messages[-1].role != "user":
            raise ValueError("El último mensaje debe ser del usuario")
        return messages


@router.post("/assistant", summary="Asistente de compra con LLM (Groq) que consulta los datos reales mediante herramientas")
async def shopping_assistant(body: AssistantRequest, user=Depends(require_user), db=Depends(get_db), es=Depends(get_es)):
    if not llm.is_configured():
        raise HTTPException(status_code=503, detail="El asistente no está configurado (falta GROQ_API_KEY)")
    wait = assistant_limiter.retry_after(str(user.get("id")))
    if wait:
        raise HTTPException(status_code=429, detail="Demasiadas preguntas seguidas. Espera un momento.",
                            headers={"Retry-After": str(wait)})

    ctx = assistant.ToolContext(db=db, es=es, user=user, authorization=user["authorization"])
    history = [message.model_dump() for message in body.messages]
    try:
        # Las herramientas usan clientes síncronos (Mongo, Elasticsearch, httpx): se ejecuta fuera del event loop
        return await run_in_threadpool(assistant.run, history, ctx)
    except llm.LLMRateLimited as exc:
        headers = {"Retry-After": str(exc.retry_after)} if exc.retry_after else None
        raise HTTPException(status_code=429, detail="El servicio de IA está saturado. Inténtalo en unos segundos.",
                            headers=headers)
    except llm.LLMError:
        raise HTTPException(status_code=502, detail="El servicio de IA no ha podido responder. Inténtalo de nuevo.")
