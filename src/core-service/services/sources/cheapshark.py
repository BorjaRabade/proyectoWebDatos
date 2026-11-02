"""
Cliente de CheapShark (https://apidocs.cheapshark.com/): agrega ofertas de ~30 tiendas
digitales de PC (GOG, Humble, Fanatical, GreenManGaming, Epic...). Precios en USD.
"""
import logging
import time
from typing import Optional

from services import http
from services.sources import GLOBAL_REGION, Offer

logger = logging.getLogger(__name__)

BASE_URL = "https://www.cheapshark.com/api/1.0"
DEAL_URL = "https://www.cheapshark.com/redirect?dealID={deal_id}"
STEAM_STORE_ID = "1"  # Steam se scrapea directamente con precio regional
STORES_TTL_SECONDS = 24 * 3600

_stores_cache: dict = {"names": {}, "expires": 0.0}


def _get(path: str, **params):
    with http.client() as c:
        response = c.get(f"{BASE_URL}{path}", params=params)
        response.raise_for_status()
        return response.json()


def store_names() -> dict[str, str]:
    if time.time() > _stores_cache["expires"]:
        try:
            stores = _get("/stores")
            _stores_cache["names"] = {s["storeID"]: s["storeName"] for s in stores if s.get("isActive")}
            _stores_cache["expires"] = time.time() + STORES_TTL_SECONDS
        except Exception as exc:  # noqa: BLE001
            logger.warning("No se pudo obtener la lista de tiendas de CheapShark: %s", exc)
    return _stores_cache["names"]


def find_game_id(steam_app_id: Optional[str], title: str) -> Optional[str]:
    """Identificador interno de CheapShark, primero por Steam App ID y si no por título exacto."""
    if steam_app_id:
        results = _get("/games", steamAppID=steam_app_id)
        if results:
            return results[0]["gameID"]
    results = _get("/games", title=title, exact=1, limit=5)
    normalized = title.casefold()
    for result in results:
        if result.get("external", "").casefold() == normalized:
            return result["gameID"]
    return None


def parse_deals(data: dict, names: dict[str, str]) -> list[Offer]:
    offers = []
    for deal in data.get("deals", []):
        store_id = deal.get("storeID")
        if store_id == STEAM_STORE_ID or store_id not in names:
            continue
        price = float(deal["price"])
        regular = float(deal.get("retailPrice") or price)
        offers.append(Offer(
            shop=names[store_id],
            price=price,
            regular_price=regular,
            discount_percent=round(float(deal.get("savings") or 0)),
            currency="USD",
            region=GLOBAL_REGION,
            url=DEAL_URL.format(deal_id=deal["dealID"]),
            source="cheapshark",
        ))
    return offers


def offers(cheapshark_id: str) -> list[Offer]:
    return parse_deals(_get("/games", id=cheapshark_id), store_names())
