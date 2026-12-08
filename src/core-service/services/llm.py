"""
Cliente del LLM: Groq expone una API compatible con OpenAI (/chat/completions).

Se usa httpx (ya era dependencia del servicio) en lugar del SDK para no añadir dependencias.
Modelo por defecto: openai/gpt-oss-120b, que admite llamadas a herramientas (tool calling).
"""
import logging
import math
import time
from typing import Optional

import httpx

import config

logger = logging.getLogger(__name__)

CHAT_COMPLETIONS_URL = "https://api.groq.com/openai/v1/chat/completions"
MAX_RATE_LIMIT_WAIT_SECONDS = 10


class LLMError(Exception):
    """El proveedor del LLM no ha podido responder."""


class LLMRateLimited(LLMError):
    def __init__(self, retry_after: Optional[int]):
        super().__init__("Límite de peticiones del LLM alcanzado")
        self.retry_after = retry_after


def _retry_after_seconds(response: httpx.Response) -> Optional[float]:
    try:
        return float(response.headers["retry-after"])
    except (KeyError, ValueError):
        return None


def is_configured() -> bool:
    return bool(config.GROQ_API_KEY)


def chat_completion(messages: list[dict], tools: Optional[list[dict]] = None, tool_choice: str = "auto") -> dict:
    """Envía la conversación al modelo y devuelve el mensaje del asistente (con content y/o tool_calls)."""
    body = {
        "model": config.GROQ_MODEL,
        "messages": messages,
        "reasoning_effort": config.GROQ_REASONING_EFFORT,
        "include_reasoning": False,  # el razonamiento interno no se muestra ni se reenvía
        "max_completion_tokens": 1500,
    }
    if tools:
        body["tools"] = tools
        body["tool_choice"] = tool_choice

    headers = {"Authorization": f"Bearer {config.GROQ_API_KEY}"}
    # Se reintenta una vez si Groq devuelve 400 "tool_use_failed" (llamada a herramienta mal formada)
    # o 429 con una espera corta (límite de tokens por minuto del plan gratuito)
    for attempt in range(2):
        try:
            with httpx.Client(timeout=config.LLM_TIMEOUT_SECONDS) as client:
                response = client.post(CHAT_COMPLETIONS_URL, json=body, headers=headers)
        except httpx.HTTPError as exc:
            raise LLMError(f"No se pudo contactar con Groq: {exc}") from exc

        if response.status_code == 429:
            retry_after = _retry_after_seconds(response)
            if attempt == 0 and retry_after is not None and retry_after <= MAX_RATE_LIMIT_WAIT_SECONDS:
                logger.warning("Groq pide esperar %.1f s (límite de peticiones); se reintenta", retry_after)
                time.sleep(retry_after)
                continue
            raise LLMRateLimited(math.ceil(retry_after) if retry_after is not None else None)
        if response.status_code == 400 and "tool_use_failed" in response.text and attempt == 0:
            logger.warning("Groq devolvió tool_use_failed; se reintenta la petición")
            continue
        if response.status_code >= 400:
            logger.error("Groq respondió %s: %s", response.status_code, response.text[:500])
            raise LLMError(f"Groq respondió con el estado {response.status_code}")
        break

    try:
        return response.json()["choices"][0]["message"]
    except (ValueError, KeyError, IndexError) as exc:
        raise LLMError("Respuesta de Groq con un formato inesperado") from exc
