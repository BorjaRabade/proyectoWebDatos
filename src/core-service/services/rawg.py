"""Cliente de la API pública de RAWG (https://rawg.io/apidocs) para metadatos de videojuegos."""
import logging
import re
from typing import Optional

import config
from services import http

logger = logging.getLogger(__name__)

BASE_URL = "https://api.rawg.io/api"
STEAM_APP_RE = re.compile(r"store\.steampowered\.com/app/(\d+)")


def is_configured() -> bool:
    return bool(config.RAWG_API_KEY)


def _get(path: str, **params) -> dict:
    with http.client() as c:
        response = c.get(f"{BASE_URL}{path}", params={"key": config.RAWG_API_KEY, **params})
        response.raise_for_status()
        return response.json()


def to_game(result: dict) -> dict:
    """Convierte un resultado de RAWG al documento de catálogo de TuScrap."""
    return {
        "game_id": result["slug"],
        "rawg_id": result["id"],
        "title": result.get("name") or result["slug"],
        "release_date": result.get("released"),
        "genres": [g["name"] for g in result.get("genres") or [] if g.get("name")],
        "tags": [t["name"] for t in result.get("tags") or [] if t.get("language") == "eng"][:15],
        "platforms": [p["platform"]["name"] for p in result.get("platforms") or [] if p.get("platform")],
        "cover_image_url": result.get("background_image"),
        "rating": result.get("rating"),
    }


def search(query: str, page_size: int = 10) -> list[dict]:
    data = _get("/games", search=query, page_size=page_size, search_precise="true")
    return [to_game(r) for r in data.get("results", [])]


def list_games(page: int = 1, page_size: int = 40, **filters) -> list[dict]:
    data = _get("/games", page=page, page_size=page_size, **filters)
    return [to_game(r) for r in data.get("results", [])]


MARKDOWN_HEADING_RE = re.compile(r"^#{1,6}\s*", re.MULTILINE)


def clean_description(text: str) -> str:
    """description_raw de RAWG trae marcas de encabezado Markdown (###Setting)."""
    return MARKDOWN_HEADING_RE.sub("", text or "").strip()


def details(rawg_id: int) -> dict:
    data = _get(f"/games/{rawg_id}")
    game = to_game(data)
    game["description"] = clean_description(data.get("description_raw") or "")
    return game


def steam_app_id(rawg_id: int) -> Optional[str]:
    """Busca, entre las tiendas que RAWG asocia al juego, el identificador de Steam."""
    try:
        data = _get(f"/games/{rawg_id}/stores")
    except Exception as exc:  # noqa: BLE001 - un fallo aquí no debe romper la petición
        logger.warning("RAWG stores falló para %s: %s", rawg_id, exc)
        return None
    for store in data.get("results", []):
        match = STEAM_APP_RE.search(store.get("url") or "")
        if match:
            return match.group(1)
    return None
