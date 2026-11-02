from typing import List, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from dependencies import get_db, get_es, require_admin
from services import catalog, pricing, rawg, upcoming

router = APIRouter()

Currency = Literal["EUR", "USD", "GBP"]
Language = Literal["es", "en", "fr", "de"]
Format = Literal["Digital", "Physical"]
CountryQuery = Query("ES", pattern=r"^[A-Za-z]{2}$", description="País ISO 3166-1 alfa-2")
GAME_ID_PATTERN = r"^[a-z0-9][a-z0-9_-]{0,254}$"


class GameModel(BaseModel):
    game_id: str = Field(pattern=GAME_ID_PATTERN)
    title: str = Field(min_length=1, max_length=255)
    genres: List[str] = []
    release_date: Optional[str] = None
    tags: List[str] = []
    description: Optional[str] = None
    cover_image_url: Optional[str] = None
    steam_app_id: Optional[str] = Field(default=None, pattern=r"^\d+$")


class ImportRequest(BaseModel):
    query: Optional[str] = Field(default=None, description="Texto a buscar en RAWG; si se omite se importan los más populares")
    pages: int = Field(default=1, ge=1, le=10)


def _load_game(db, es, game_id: str) -> dict:
    game = catalog.get_game(db, es, game_id)
    if game is None:
        raise HTTPException(status_code=404, detail="Juego no encontrado en el catálogo")
    return game


# --- Rutas estáticas (deben ir antes de /{game_id}) ---

@router.get("/search", summary="Búsqueda difusa por título, etiquetas o descripción, con filtro por género")
def search_games(q: str = "", genre: Optional[str] = None, limit: int = Query(20, ge=1, le=50),
                 db=Depends(get_db), es=Depends(get_es)):
    return catalog.search(db, es, q.strip(), genre, limit)


@router.get("/genres", summary="Géneros disponibles en el catálogo")
def list_genres(es=Depends(get_es)):
    return catalog.genres(es)


@router.get("/trending", summary="Juegos con mayores descuentos capturados recientemente")
def trending(country: str = CountryQuery, currency: Currency = "EUR", limit: int = Query(12, ge=1, le=50),
             db=Depends(get_db)):
    return pricing.trending(db, country.upper(), currency, limit)


@router.get("/summary", summary="Título, portada y mejor precio de varios juegos (lo usa la wishlist)")
def summary(ids: str = Query(..., description="game_ids separados por comas"), country: str = CountryQuery,
            currency: Currency = "EUR", db=Depends(get_db)):
    game_ids = [i for i in ids.split(",") if i][:100]
    return pricing.summaries(db, game_ids, country.upper(), currency)


@router.get("/upcoming/compare", summary="Próximos lanzamientos con sus precios de reserva, del más barato al más caro")
def upcoming_compare(country: str = CountryQuery, currency: Currency = "EUR", limit: int = Query(10, ge=1, le=20),
                     db=Depends(get_db), es=Depends(get_es)):
    if not rawg.is_configured():
        raise HTTPException(status_code=503, detail="RAWG_API_KEY no configurada")
    return upcoming.compare(db, es, country.upper(), currency, limit)


@router.post("", dependencies=[Depends(require_admin)], summary="Alta o actualización manual de un juego (admin)")
def add_game(game: GameModel, db=Depends(get_db), es=Depends(get_es)):
    catalog.upsert_games(db, es, [game.model_dump(exclude_none=True)])
    return {"message": "Juego guardado e indexado correctamente", "game": game.model_dump()}


@router.post("/import", dependencies=[Depends(require_admin)], summary="Importa juegos desde RAWG (admin)")
def import_games(body: ImportRequest, db=Depends(get_db), es=Depends(get_es)):
    if not rawg.is_configured():
        raise HTTPException(status_code=503, detail="RAWG_API_KEY no configurada")
    if body.query:
        count = catalog.upsert_games(db, es, rawg.search(body.query, page_size=20))
    else:
        count = catalog.import_from_rawg(db, es, pages=body.pages, ordering="-added")
    return {"message": "Importación completada", "imported": count}


# --- Rutas de un juego concreto ---

@router.get("/{game_id}", summary="Ficha del juego con metadatos enriquecidos y traducidos")
def get_game(game_id: str, lang: Language = "es", db=Depends(get_db), es=Depends(get_es)):
    return catalog.localized(db, _load_game(db, es, game_id), lang)


@router.get("/{game_id}/prices", summary="Precios actuales en cada tienda, del más barato al más caro")
def get_prices(game_id: str, country: str = CountryQuery, currency: Currency = "EUR",
               format: Optional[Format] = None, refresh: bool = False,
               db=Depends(get_db), es=Depends(get_es)):
    game = _load_game(db, es, game_id)
    offers = pricing.get_offers(db, game, country.upper(), currency, format, refresh)
    return {
        "game_id": game_id,
        "country": country.upper(),
        "currency": currency,
        "updated_at": (db.games.find_one({"game_id": game_id}, {"prices_updated_at": 1}) or {})
                      .get("prices_updated_at", {}).get(country.upper()),
        "best_offer": pricing.best_offer(offers),
        "offers": offers,
    }


@router.get("/{game_id}/history", summary="Serie temporal de precios para la gráfica")
def get_history(game_id: str, country: str = CountryQuery, currency: Currency = "EUR",
                days: int = Query(180, ge=1, le=730), db=Depends(get_db)):
    return pricing.history(db, game_id, country.upper(), currency, days)
