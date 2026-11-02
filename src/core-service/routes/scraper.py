from fastapi import APIRouter, Depends, HTTPException, Query

from dependencies import get_db, get_es, require_admin
from services import catalog, pricing, scheduler

router = APIRouter(dependencies=[Depends(require_admin)])


@router.post("/trigger/{game_id}", summary="Fuerza el scraping de un juego (admin)")
def trigger_scraper(game_id: str, country: str = Query("ES", pattern=r"^[A-Za-z]{2}$"),
                    db=Depends(get_db), es=Depends(get_es)):
    game = catalog.get_game(db, es, game_id)
    if game is None:
        raise HTTPException(status_code=404, detail="Juego no encontrado en el catálogo")
    if not game.get("steam_app_id") and not game.get("cheapshark_id"):
        raise HTTPException(status_code=422, detail="No se conoce ninguna tienda para este juego")
    captured = pricing.refresh_prices(db, game, country.upper())
    return {"message": "Scraping ejecutado", "game_id": game_id, "captured_offers": captured}


@router.post("/refresh-tracked", summary="Ejecuta ahora el refresco periódico de precios (admin)")
def refresh_tracked(db=Depends(get_db)):
    return {"refreshed": scheduler.refresh_tracked_games(db)}
