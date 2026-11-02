"""Refresco periódico de precios de los juegos que los usuarios están siguiendo."""
import asyncio
import logging
import time
from datetime import datetime, timedelta, timezone

from fastapi.concurrency import run_in_threadpool
from pymongo.database import Database

import config
from services import pricing
from services.sources import GLOBAL_REGION

logger = logging.getLogger(__name__)

PAUSE_BETWEEN_GAMES_SECONDS = 2  # cortesía con las tiendas para no saturarlas


def refresh_tracked_games(db: Database) -> int:
    """Refresca los juegos consultados recientemente, en cada país en que se consultaron."""
    since = datetime.now(timezone.utc) - timedelta(days=config.TRACKED_GAME_DAYS)
    refreshed = 0
    for game in db.games.find({"tracked_at": {"$gte": since}}, {"_id": 0}):
        regions = [r for r in (game.get("prices_updated_at") or {}) if r != GLOBAL_REGION] or ["ES"]
        for region in regions:
            if pricing.is_stale(game, region):
                pricing.refresh_prices(db, game, region)
                refreshed += 1
                time.sleep(PAUSE_BETWEEN_GAMES_SECONDS)
    return refreshed


async def run_forever(db: Database) -> None:
    interval = config.SCRAPE_INTERVAL_MINUTES * 60
    while True:
        await asyncio.sleep(interval)
        try:
            refreshed = await run_in_threadpool(refresh_tracked_games, db)
            logger.info("Refresco periódico completado: %s capturas", refreshed)
        except Exception:  # noqa: BLE001
            logger.exception("Error en el refresco periódico de precios")
