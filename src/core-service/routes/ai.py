from concurrent.futures import ThreadPoolExecutor
from typing import List, Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from dependencies import get_db, get_es
from services import catalog, pricing
from services.optimizer import Candidate, optimize

router = APIRouter()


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
    country = body.country.upper()

    def best_price(item: WishlistItem):
        game = catalog.get_game(db, es, item.game_id)
        if game is None:
            return item, None, None
        return item, game, pricing.best_offer(pricing.get_offers(db, game, country, body.currency))

    with ThreadPoolExecutor(max_workers=4) as executor:
        priced = list(executor.map(best_price, body.items))

    offers = {item.game_id: (game, offer) for item, game, offer in priced if offer}
    chosen = optimize(body.budget, [
        Candidate(item.game_id, offer["converted_price"], item.priority)
        for item, _, offer in priced if offer
    ])
    chosen_ids = {c.game_id for c in chosen}
    total = round(sum(c.price for c in chosen), 2)

    def describe(game_id: str) -> dict:
        game, offer = offers[game_id]
        return {"game_id": game_id, "title": game.get("title"), "cover_image_url": game.get("cover_image_url"),
                "offer": offer}

    return {
        "budget": body.budget,
        "currency": body.currency,
        "total": total,
        "remaining": round(body.budget - total, 2),
        "selected": [describe(c.game_id) for c in chosen],
        "not_selected": [describe(game_id) for game_id in offers if game_id not in chosen_ids],
        "without_price": [item.game_id for item, _, offer in priced if not offer],
        "method": "knapsack-0/1 (programación dinámica) ponderado por prioridad de la wishlist",
    }
