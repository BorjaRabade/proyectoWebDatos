"""Comparativa de precios de reserva (pre-order) de los próximos lanzamientos."""
import logging
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta

from elasticsearch import Elasticsearch
from pymongo.database import Database

from services import catalog, pricing, rawg

logger = logging.getLogger(__name__)

CACHE_SECONDS = 3600
_cache: dict = {}
_lock = threading.Lock()


def _compare_one(db: Database, game_id: str, country: str, target_currency: str) -> dict:
    game = db.games.find_one({"game_id": game_id}, {"_id": 0, "translations": 0})
    if "store_ids_resolved_at" not in game:
        game = catalog.resolve_store_ids(db, game)
    offers = pricing.get_offers(db, game, country, target_currency)
    return {
        "game_id": game_id,
        "title": game.get("title"),
        "release_date": game.get("release_date"),
        "cover_image_url": game.get("cover_image_url"),
        "genres": game.get("genres", []),
        "offers": offers,
        "best_offer": pricing.best_offer(offers),
    }


def compare(db: Database, es: Elasticsearch, country: str, target_currency: str, limit: int = 10) -> list[dict]:
    key = (country, target_currency, limit)
    with _lock:
        cached = _cache.get(key)
        if cached and cached[0] > time.time():
            return cached[1]

    today = date.today()
    games = rawg.list_games(page_size=limit, dates=f"{today},{today + timedelta(days=365)}", ordering="-added")
    catalog.upsert_games(db, es, games)
    with ThreadPoolExecutor(max_workers=4) as executor:
        results = list(executor.map(lambda g: _compare_one(db, g["game_id"], country, target_currency), games))

    # Primero los que ya se pueden reservar, de más barato a más caro
    results.sort(key=lambda r: (r["best_offer"] is None, (r["best_offer"] or {}).get("converted_price") or 0))
    with _lock:
        _cache[key] = (time.time() + CACHE_SECONDS, results)
    return results
