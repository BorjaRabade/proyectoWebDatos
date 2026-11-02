"""
Precios: captura (scraping), histórico en MongoDB y comparación entre tiendas.

Cada captura se guarda como un documento nuevo en price_history, de modo que la colección
es a la vez el histórico (gráfica) y la fuente de la "última oferta" de cada tienda.
"""
import logging
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from typing import Iterable, Optional

from pymongo.database import Database

import config
from services import currency, notifier
from services.sources import GLOBAL_REGION, Offer, cheapshark, steam

logger = logging.getLogger(__name__)

LATEST_WINDOW = timedelta(days=7)


def _now() -> datetime:
    return datetime.now(timezone.utc)


def is_stale(game: dict, region: str) -> bool:
    updated = (game.get("prices_updated_at") or {}).get(region)
    if updated is None:
        return True
    if updated.tzinfo is None:
        updated = updated.replace(tzinfo=timezone.utc)
    return _now() - updated > timedelta(minutes=config.PRICE_TTL_MINUTES)


def refresh_prices(db: Database, game: dict, country: str) -> int:
    """Scrapea las fuentes disponibles para el juego y guarda las ofertas en el histórico."""
    jobs = {}
    with ThreadPoolExecutor(max_workers=2) as pool:
        if game.get("steam_app_id"):
            jobs[country] = pool.submit(steam.scrape, game["steam_app_id"], country)
        # CheapShark no depende del país: se refresca con su propio TTL
        if game.get("cheapshark_id") and is_stale(game, GLOBAL_REGION):
            jobs[GLOBAL_REGION] = pool.submit(cheapshark.offers, game["cheapshark_id"])

    now = _now()
    offers: list[Offer] = []
    updated = {f"prices_updated_at.{country}": now, "tracked_at": now}
    for region, job in jobs.items():
        try:
            offers.extend(job.result())
            updated[f"prices_updated_at.{region}"] = now
        except Exception as exc:  # noqa: BLE001 - una fuente caída no debe impedir usar las demás
            logger.warning("Fallo al obtener precios de %s (%s): %s", game["game_id"], region, exc)

    if offers:
        db.price_history.insert_many([{**o.to_dict(), "game_id": game["game_id"], "capture_date": now} for o in offers])
    db.games.update_one({"game_id": game["game_id"]}, {"$set": updated})
    if offers:
        notifier.notify_price_update(game, best_offers_by_currency(latest_offers(db, game["game_id"])))
    return len(offers)


def record_manual_price(db: Database, game_id: str, offer: Offer) -> dict:
    doc = {**offer.to_dict(), "game_id": game_id, "capture_date": _now()}
    db.price_history.insert_one(doc)
    doc.pop("_id", None)
    game = db.games.find_one({"game_id": game_id}, {"_id": 0}) or {"game_id": game_id}
    notifier.notify_price_update(game, best_offers_by_currency(latest_offers(db, game_id)))
    return doc


def latest_offers(db: Database, game_id: str, regions: Optional[Iterable[str]] = None) -> list[dict]:
    """Última oferta capturada de cada tienda/edición/formato/región en la última semana."""
    match = {"game_id": game_id, "capture_date": {"$gte": _now() - LATEST_WINDOW}, "price": {"$exists": True}}
    if regions is not None:
        match["region"] = {"$in": list(regions)}
    pipeline = [
        {"$match": match},
        {"$sort": {"capture_date": -1}},
        {"$group": {
            "_id": {"shop": "$shop", "edition": "$edition", "format": "$format", "region": "$region"},
            "doc": {"$first": "$$ROOT"},
        }},
        {"$replaceRoot": {"newRoot": "$doc"}},
        {"$project": {"_id": 0}},
    ]
    return list(db.price_history.aggregate(pipeline))


def with_conversion(offers: list[dict], target_currency: str) -> list[dict]:
    """Añade converted_price en la moneda del usuario y ordena de más barata a más cara."""
    rates = currency.rates_from_eur()
    result = [
        {**o, "converted_price": currency.convert(o["price"], o["currency"], target_currency, rates),
         "converted_currency": target_currency}
        for o in offers
    ]
    return sorted(result, key=lambda o: (o["converted_price"] is None, o["converted_price"] or 0))


def get_offers(db: Database, game: dict, country: str, target_currency: str,
               fmt: Optional[str] = None, refresh: bool = False) -> list[dict]:
    if refresh or is_stale(game, country):
        refresh_prices(db, game, country)
    offers = latest_offers(db, game["game_id"], [country, GLOBAL_REGION])
    if fmt:
        offers = [o for o in offers if o.get("format") == fmt]
    return with_conversion(offers, target_currency)


def best_offer(offers: list[dict]) -> Optional[dict]:
    """Oferta más barata de una lista ya convertida y ordenada."""
    priced = [o for o in offers if o.get("converted_price") is not None]
    if not priced:
        return None
    best = priced[0]
    return {key: best.get(key) for key in (
        "shop", "edition", "format", "converted_price", "converted_currency", "price", "currency",
        "discount_percent", "url")}


def best_offers_by_currency(offers: list[dict]) -> dict:
    """Mejor precio expresado en cada moneda soportada (lo usan las alertas de precio)."""
    result = {}
    for code in config.SUPPORTED_CURRENCIES:
        best = best_offer(with_conversion(offers, code))
        if best:
            result[code] = {"price": best["converted_price"], "shop": best["shop"], "url": best["url"]}
    return result


def history(db: Database, game_id: str, country: str, target_currency: str, days: int = 180) -> list[dict]:
    cursor = db.price_history.find(
        {"game_id": game_id, "region": {"$in": [country, GLOBAL_REGION]},
         "capture_date": {"$gte": _now() - timedelta(days=days)}},
        {"_id": 0},
    ).sort("capture_date", 1)
    rates = currency.rates_from_eur()
    return [
        {**doc, "converted_price": currency.convert(doc["price"], doc["currency"], target_currency, rates),
         "converted_currency": target_currency}
        for doc in cursor
    ]


def summaries(db: Database, game_ids: list[str], country: str, target_currency: str) -> dict:
    """Título, portada y mejor oferta (sin scrapear) de varios juegos; lo usa la wishlist."""
    games = {g["game_id"]: g for g in db.games.find(
        {"game_id": {"$in": game_ids}}, {"_id": 0, "game_id": 1, "title": 1, "cover_image_url": 1})}
    return {
        game_id: {
            "title": game.get("title"),
            "cover_image_url": game.get("cover_image_url"),
            "best_offer": best_offer(with_conversion(
                latest_offers(db, game_id, [country, GLOBAL_REGION]), target_currency)),
        }
        for game_id, game in games.items()
    }


def trending(db: Database, country: str, target_currency: str, limit: int = 12) -> list[dict]:
    """Juegos con mayor descuento entre las capturas recientes (portada de la app)."""
    pipeline = [
        {"$match": {"capture_date": {"$gte": _now() - timedelta(days=2)}, "discount_percent": {"$gt": 0},
                    "region": {"$in": [country, GLOBAL_REGION]}, "edition": "Standard"}},
        {"$sort": {"discount_percent": -1, "capture_date": -1}},
        {"$group": {"_id": "$game_id", "doc": {"$first": "$$ROOT"}}},
        {"$replaceRoot": {"newRoot": "$doc"}},
        {"$sort": {"discount_percent": -1}},
        {"$limit": limit},
        {"$project": {"_id": 0}},
    ]
    deals = with_conversion(list(db.price_history.aggregate(pipeline)), target_currency)
    games = {g["game_id"]: g for g in db.games.find(
        {"game_id": {"$in": [d["game_id"] for d in deals]}}, {"_id": 0, "game_id": 1, "title": 1, "cover_image_url": 1})}
    rates = currency.rates_from_eur()
    result = [
        {**games[d["game_id"]], "best_offer": {
            **{k: d.get(k) for k in ("shop", "edition", "format", "price", "currency", "discount_percent", "url")},
            "converted_price": d["converted_price"], "converted_currency": target_currency,
            "converted_regular_price": currency.convert(d.get("regular_price") or d["price"], d["currency"], target_currency, rates),
        }}
        for d in deals if d["game_id"] in games
    ]
    return sorted(result, key=lambda g: -g["best_offer"]["discount_percent"])
