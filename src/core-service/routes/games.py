from fastapi import APIRouter, Request, HTTPException
from pydantic import BaseModel
from typing import List, Optional

router = APIRouter()

# Esquema de validación de datos de entrada
class GameModel(BaseModel):
    game_id: str
    title: str
    genres: List[str] = []
    release_date: Optional[str] = None
    tags: List[str] = []

@router.post("")
def add_game(game: GameModel, request: Request):
    db = request.app.state.mongo_db
    es = request.app.state.es_client
    
    game_dict = game.dict()
    
    try:
        # 1. Guardar en MongoDB (Colección 'games')
        # upsert=True actualiza si existe, o inserta si es nuevo
        db.games.update_one(
            {"game_id": game.game_id}, 
            {"$set": game_dict}, 
            upsert=True
        )
        
        # 2. Sincronizar con ElasticSearch (Índice 'games')
        es.index(
            index="games", 
            id=game.game_id, 
            document={"title": game.title, "game_id": game.game_id}
        )
        
        return {"message": "Juego guardado e indexado correctamente", "game": game_dict}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error interno: {str(e)}")

@router.get("/search")
def search_games(q: str, request: Request):
    es = request.app.state.es_client
    
    try:
        # Consulta de búsqueda difusa (Fuzzy Search) en ElasticSearch
        query = {
            "query": {
                "match": {
                    "title": {
                        "query": q,
                        "fuzziness": "AUTO" # Permite errores tipográficos leves
                    }
                }
            }
        }
        
        # Ignorar error 404 si el índice aún no existe
        if not es.indices.exists(index="games"):
            return []
            
        res = es.search(index="games", body=query)
        hits = res["hits"]["hits"]
        
        # Devolver solo los datos limpios encontrados
        return [hit["_source"] for hit in hits]
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error de búsqueda: {str(e)}")