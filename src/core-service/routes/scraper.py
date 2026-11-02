from fastapi import APIRouter, Request, HTTPException
from services.scraper import scrape_store_example

router = APIRouter()

@router.post("/trigger/{game_id}")
async def trigger_scraper(game_id: str, request: Request):
    db = request.app.state.mongo_db
    
    # URL ficticia que leerías de tu catálogo de juegos
    target_url = f"https://tienda-ejemplo.com/juegos/{game_id}"
    
    # Ejecutar el scraper asíncrono
    scraped_data = await scrape_store_example(game_id, target_url)
    
    if not scraped_data:
        raise HTTPException(status_code=500, detail="Fallo al extraer datos de la tienda")
        
    try:
        # Guardar directamente en el histórico de precios
        result = db.price_history.insert_one(scraped_data)
        scraped_data["_id"] = str(result.inserted_id)
        
        return {
            "message": "Scraping ejecutado y precio guardado", 
            "data": scraped_data
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error al guardar en BD: {str(e)}")