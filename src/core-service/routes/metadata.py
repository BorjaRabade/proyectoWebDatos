from fastapi import APIRouter, HTTPException
from services.metadata_api import fetch_game_metadata

router = APIRouter()

@router.get("/{game_title}")
async def get_metadata(game_title: str, lang: str = "es"):
    data = await fetch_game_metadata(game_title, lang) # Le pasamos el idioma
    if not data:
        raise HTTPException(status_code=404, detail="No se encontraron metadatos")
    return {"message": "Metadatos recuperados", "data": data}
