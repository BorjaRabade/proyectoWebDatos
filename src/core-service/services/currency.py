"""Conversión de divisas con los tipos de referencia del BCE (Frankfurter, sin API key)."""
import logging
import threading
import time

from services import http

logger = logging.getLogger(__name__)

RATES_URL = "https://api.frankfurter.dev/v1/latest"
CACHE_SECONDS = 12 * 3600
# Valores aproximados para no bloquear la app si la API de tipos de cambio no responde
FALLBACK_RATES_FROM_EUR = {"EUR": 1.0, "USD": 1.12, "GBP": 0.84}

_lock = threading.Lock()
_cache = {"rates": dict(FALLBACK_RATES_FROM_EUR), "expires": 0.0}


def rates_from_eur() -> dict[str, float]:
    with _lock:
        if time.time() > _cache["expires"]:
            try:
                with http.client() as c:
                    response = c.get(RATES_URL, params={"base": "EUR"})
                    response.raise_for_status()
                    _cache["rates"] = {"EUR": 1.0, **response.json()["rates"]}
                    _cache["expires"] = time.time() + CACHE_SECONDS
            except Exception as exc:  # noqa: BLE001
                logger.warning("No se pudieron actualizar los tipos de cambio: %s", exc)
                _cache["expires"] = time.time() + 600  # reintentar en 10 minutos
        return _cache["rates"]


def convert(amount: float, from_currency: str, to_currency: str, rates: dict[str, float] | None = None) -> float | None:
    """Convierte usando el EUR como divisa pivote. Devuelve None si alguna divisa es desconocida."""
    if from_currency == to_currency:
        return round(amount, 2)
    rates = rates or rates_from_eur()
    if from_currency not in rates or to_currency not in rates:
        return None
    return round(amount / rates[from_currency] * rates[to_currency], 2)
