"""Avisa al Users Service de los nuevos precios para que evalúe las alertas de los usuarios."""
import logging

import config
from services import http

logger = logging.getLogger(__name__)


def notify_price_update(game: dict, best_offers: dict) -> None:
    """best_offers: {"EUR": {"price", "shop", "url"}, "USD": {...}, ...}"""
    if not config.INTERNAL_API_KEY:
        logger.warning("INTERNAL_API_KEY no configurada: no se evalúan las alertas")
        return
    if not best_offers:
        return
    try:
        with http.client(headers={"X-Internal-Key": config.INTERNAL_API_KEY}) as c:
            response = c.post(
                f"{config.USERS_SERVICE_URL}/internal/price-updates",
                json={"game_id": game["game_id"], "title": game.get("title"), "best_offers": best_offers},
            )
            response.raise_for_status()
            result = response.json()
            if result.get("triggered"):
                logger.info("Alertas disparadas para %s: %s", game["game_id"], result["triggered"])
    except Exception as exc:  # noqa: BLE001 - el fallo de notificación no debe romper el scraping
        logger.warning("No se pudo notificar al Users Service (%s): %s", game["game_id"], exc)
