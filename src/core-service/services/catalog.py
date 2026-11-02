"""
Catálogo de juegos: MongoDB es la fuente de verdad y Elasticsearch el índice de búsqueda.
Los juegos se importan desde RAWG (seed inicial, búsquedas sin resultados y próximos lanzamientos).
"""
import logging
from datetime import datetime, timezone
from typing import Optional

from elasticsearch import Elasticsearch, helpers
from pymongo import UpdateOne
from pymongo.database import Database

from services import rawg, translation
from services.sources import cheapshark

logger = logging.getLogger(__name__)

INDEX = "games"
INDEX_MAPPING = {
    "properties": {
        "game_id": {"type": "keyword"},
        "title": {"type": "text", "fields": {"keyword": {"type": "keyword", "ignore_above": 256}}},
        "description": {"type": "text"},
        "genres": {"type": "keyword"},
        "tags": {"type": "keyword"},
        "platforms": {"type": "keyword"},
        "release_date": {"type": "date", "format": "yyyy-MM-dd", "ignore_malformed": True},
        "rating": {"type": "float"},
        "cover_image_url": {"type": "keyword", "index": False},
    }
}
ES_FIELDS = list(INDEX_MAPPING["properties"].keys())
PUBLIC_PROJECTION = {"_id": 0, "translations": 0}
MIN_RESULTS_BEFORE_RAWG = 3


def _es_doc(game: dict) -> dict:
    return {field: game.get(field) for field in ES_FIELDS}


def ensure_indexes(db: Database, es: Elasticsearch) -> None:
    db.games.create_index("game_id", unique=True)
    db.games.create_index("rawg_id", sparse=True)
    db.games.create_index("tracked_at")
    db.price_history.create_index([("game_id", 1), ("capture_date", -1)])
    db.price_history.create_index([("capture_date", -1), ("discount_percent", -1)])

    # Si el índice existe con un mapping antiguo (sin description/genres keyword) se recrea desde Mongo
    if es.indices.exists(index=INDEX):
        properties = es.indices.get_mapping(index=INDEX)[INDEX]["mappings"].get("properties", {})
        if properties.get("genres", {}).get("type") == "keyword" and "description" in properties:
            return
        logger.info("Recreando el índice '%s' con el mapping actual", INDEX)
        es.indices.delete(index=INDEX)
    es.indices.create(index=INDEX, mappings=INDEX_MAPPING)
    reindex_all(db, es)


def reindex_all(db: Database, es: Elasticsearch) -> int:
    actions = ({"_index": INDEX, "_id": g["game_id"], "_source": _es_doc(g)} for g in db.games.find({}, {"_id": 0}))
    indexed, _ = helpers.bulk(es, actions, refresh="wait_for")
    logger.info("Reindexados %s juegos en Elasticsearch", indexed)
    return indexed


def upsert_games(db: Database, es: Elasticsearch, games: list[dict]) -> int:
    """Inserta o actualiza juegos en Mongo y sincroniza Elasticsearch."""
    if not games:
        return 0
    now = datetime.now(timezone.utc)
    db.games.bulk_write([
        UpdateOne(
            {"game_id": g["game_id"]},
            {"$set": {**{k: v for k, v in g.items() if v is not None}, "updated_at": now},
             "$setOnInsert": {"created_at": now}},
            upsert=True,
        )
        for g in games
    ])
    stored = db.games.find({"game_id": {"$in": [g["game_id"] for g in games]}}, {"_id": 0})
    helpers.bulk(es, ({"_index": INDEX, "_id": g["game_id"], "_source": _es_doc(g)} for g in stored), refresh="wait_for")
    return len(games)


def import_from_rawg(db: Database, es: Elasticsearch, pages: int = 1, **filters) -> int:
    total = 0
    for page in range(1, pages + 1):
        total += upsert_games(db, es, rawg.list_games(page=page, **filters))
    return total


def seed_if_empty(db: Database, es: Elasticsearch, pages: int) -> None:
    # Se considera vacío si no hay juegos importados de RAWG (los creados a mano no cuentan)
    if not rawg.is_configured() or pages <= 0 or db.games.count_documents({"rawg_id": {"$exists": True}}) >= 40:
        return
    try:
        count = import_from_rawg(db, es, pages=pages, ordering="-added")
        logger.info("Catálogo inicial importado desde RAWG: %s juegos", count)
    except Exception as exc:  # noqa: BLE001
        logger.error("No se pudo importar el catálogo inicial desde RAWG: %s", exc)


def _search_es(es: Elasticsearch, q: str, genre: Optional[str], limit: int) -> list[dict]:
    if not es.indices.exists(index=INDEX):
        return []
    must = (
        {"multi_match": {"query": q, "fields": ["title^3", "tags", "description"], "fuzziness": "AUTO"}}
        if q else {"match_all": {}}
    )
    query = {"bool": {"must": [must], "filter": [{"term": {"genres": genre}}] if genre else []}}
    sort = None if q else [{"rating": {"order": "desc", "missing": "_last"}}]
    res = es.search(index=INDEX, query=query, size=limit, sort=sort)
    return [hit["_source"] for hit in res["hits"]["hits"]]


def search(db: Database, es: Elasticsearch, q: str, genre: Optional[str] = None, limit: int = 20) -> list[dict]:
    """Búsqueda difusa. Si apenas hay resultados se consulta RAWG y se amplía el catálogo."""
    results = _search_es(es, q, genre, limit)
    if q and len(results) < MIN_RESULTS_BEFORE_RAWG and rawg.is_configured():
        try:
            if upsert_games(db, es, rawg.search(q)):
                results = _search_es(es, q, genre, limit)
        except Exception as exc:  # noqa: BLE001
            logger.warning("Búsqueda en RAWG fallida para '%s': %s", q, exc)
    return results


def genres(es: Elasticsearch) -> list[str]:
    if not es.indices.exists(index=INDEX):
        return []
    res = es.search(index=INDEX, size=0, aggs={"genres": {"terms": {"field": "genres", "size": 50}}})
    return sorted(bucket["key"] for bucket in res["aggregations"]["genres"]["buckets"])


def get_game(db: Database, es: Elasticsearch, game_id: str) -> Optional[dict]:
    """Devuelve el juego completando, la primera vez, la descripción e identificadores de tiendas."""
    game = db.games.find_one({"game_id": game_id}, {"_id": 0})
    if game is None:
        return None
    if "description" not in game and rawg.is_configured():
        game = _enrich_from_rawg(db, es, game)
    if "store_ids_resolved_at" not in game:
        game = resolve_store_ids(db, game)
    return game


def _enrich_from_rawg(db: Database, es: Elasticsearch, game: dict) -> dict:
    try:
        rawg_id = game.get("rawg_id")
        if rawg_id is None:  # juegos antiguos dados de alta a mano: solo se aceptan coincidencias exactas
            match = next((r for r in rawg.search(game["title"], page_size=5)
                          if r["title"].casefold() == game["title"].casefold()), None)
            rawg_id = match["rawg_id"] if match else None
        if rawg_id is None:
            db.games.update_one({"game_id": game["game_id"]}, {"$set": {"description": ""}})
            return {**game, "description": ""}
        enriched = rawg.details(rawg_id)
        enriched["game_id"] = game["game_id"]  # se conserva el identificador existente
        upsert_games(db, es, [enriched])
        return db.games.find_one({"game_id": game["game_id"]}, {"_id": 0})
    except Exception as exc:  # noqa: BLE001
        logger.warning("No se pudo enriquecer %s desde RAWG: %s", game["game_id"], exc)
        return game


def resolve_store_ids(db: Database, game: dict) -> dict:
    """Averigua el Steam App ID y el ID de CheapShark necesarios para scrapear precios."""
    steam_app_id = game.get("steam_app_id")
    cheapshark_id = game.get("cheapshark_id")
    try:
        if not steam_app_id and game.get("rawg_id"):
            steam_app_id = rawg.steam_app_id(game["rawg_id"])
        if not cheapshark_id:
            cheapshark_id = cheapshark.find_game_id(steam_app_id, game["title"])
    except Exception as exc:  # noqa: BLE001
        logger.warning("No se pudieron resolver las tiendas de %s: %s", game["game_id"], exc)
        return game  # se reintentará en la próxima petición

    update = {"steam_app_id": steam_app_id, "cheapshark_id": cheapshark_id,
              "store_ids_resolved_at": datetime.now(timezone.utc)}
    db.games.update_one({"game_id": game["game_id"]}, {"$set": update})
    return {**game, **update}


def localized(db: Database, game: dict, lang: str) -> dict:
    """Devuelve el juego con la sinopsis traducida, cacheando la traducción en Mongo.
    Los géneros (lista cerrada de RAWG) se traducen en el frontend con i18n."""
    description = rawg.clean_description(game.get("description") or "")
    public = {**{k: v for k, v in game.items() if k != "translations"}, "description": description}
    if lang == "en" or not description:
        return public
    cached = (game.get("translations") or {}).get(lang, {}).get("description")
    if cached is None:
        cached = translation.translate_texts([description], lang)[0]
        if cached != description:  # solo se cachea si la traducción ha funcionado
            db.games.update_one({"game_id": game["game_id"]}, {"$set": {f"translations.{lang}.description": cached}})
    return {**public, "description": rawg.clean_description(cached)}
