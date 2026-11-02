from fastapi import APIRouter, Request, HTTPException
from pydantic import BaseModel
from typing import List
from datetime import datetime

router = APIRouter()

# Esquema de datos para registrar un precio
class PriceEntryModel(BaseModel):
    game_id: str
    shop: str
    actual_price: float
    format: str  # "Físico" o "Digital"
    currency: str

@router.post("")
def record_price(price: PriceEntryModel, request: Request):
    db = request.app.state.mongo_db
    
    # Convertir a diccionario y añadir la fecha exacta de captura
    price_dict = price.dict()
    price_dict["capture_date"] = datetime.utcnow()
    
    try:
        # Insertar en la colección 'price_history'
        result = db.price_history.insert_one(price_dict)
        
        # Preparar la respuesta (convirtiendo el ObjectId de Mongo a string)
        price_dict["_id"] = str(result.inserted_id)
        return {"message": "Precio registrado en el histórico", "data": price_dict}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error al guardar precio: {str(e)}")

@router.get("/{game_id}")
def get_price_history(game_id: str, request: Request):
    db = request.app.state.mongo_db
    
    try:
        # Buscar todos los precios de ese juego y ordenarlos cronológicamente
        cursor = db.price_history.find({"game_id": game_id}).sort("capture_date", 1)
        
        history = []
        for doc in cursor:
            doc["_id"] = str(doc["_id"])  # Convertir ObjectId para que sea serializable en JSON
            history.append(doc)
            
        return history
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error al obtener histórico: {str(e)}")