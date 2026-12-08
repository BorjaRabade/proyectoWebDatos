"""
Optimización de la wishlist: obtiene el mejor precio de cada juego y elige la combinación
que más valor da sin superar el presupuesto. La usan el endpoint del optimizador y el asistente.
"""
from concurrent.futures import ThreadPoolExecutor

from elasticsearch import Elasticsearch
from pymongo.database import Database

from services import catalog, pricing
from services.optimizer import Candidate, optimize

METHOD = "knapsack-0/1 (programación dinámica) ponderado por prioridad de la wishlist"


def optimize_wishlist(db: Database, es: Elasticsearch, budget: float, currency: str, country: str,
                      items: list[tuple[str, int]]) -> dict:
    """items: pares (game_id, prioridad), donde una prioridad menor indica un juego más deseado."""
    country = country.upper()

    def best_price(item: tuple[str, int]):
        game = catalog.get_game(db, es, item[0])
        if game is None:
            return item, None, None
        return item, game, pricing.best_offer(pricing.get_offers(db, game, country, currency))

    with ThreadPoolExecutor(max_workers=4) as executor:
        priced = list(executor.map(best_price, items))

    offers = {game_id: (game, offer) for (game_id, _), game, offer in priced if offer}
    chosen = optimize(budget, [
        Candidate(game_id, offer["converted_price"], priority)
        for (game_id, priority), _, offer in priced if offer
    ])
    chosen_ids = {c.game_id for c in chosen}
    total = round(sum(c.price for c in chosen), 2)

    def describe(game_id: str) -> dict:
        game, offer = offers[game_id]
        return {"game_id": game_id, "title": game.get("title"), "cover_image_url": game.get("cover_image_url"),
                "offer": offer}

    return {
        "budget": budget,
        "currency": currency,
        "total": total,
        "remaining": round(budget - total, 2),
        "selected": [describe(c.game_id) for c in chosen],
        "not_selected": [describe(game_id) for game_id in offers if game_id not in chosen_ids],
        "without_price": [game_id for (game_id, _), _, offer in priced if not offer],
        "method": METHOD,
    }
