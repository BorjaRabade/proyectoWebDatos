import httpx
import os
from deep_translator import GoogleTranslator

RAWG_API_KEY = os.getenv("RAWG_API_KEY")

async def fetch_game_metadata(game_title: str, lang: str = "es") -> dict:
    if not RAWG_API_KEY:
        return fallback_mock_data(game_title)

    try:
        async with httpx.AsyncClient() as client:
            search_url = f"https://api.rawg.io/api/games?search={game_title}&key={RAWG_API_KEY}"
            search_res = await client.get(search_url)
            
            if search_res.status_code == 200:
                data = search_res.json()
                if data.get("results"):
                    game_info = data["results"][0]
                    game_id = game_info["id"]
                    
                    detail_url = f"https://api.rawg.io/api/games/{game_id}?key={RAWG_API_KEY}"
                    detail_res = await client.get(detail_url)
                    
                    description = "Description not available."
                    genres_list = [g.get("name") for g in game_info.get("genres", []) if g.get("name")]
                    
                    if detail_res.status_code == 200:
                        detail_data = detail_res.json()
                        description = detail_data.get("description_raw") or detail_data.get("description", description)
                        rawg_genres = detail_data.get("genres", [])
                        genres_list = [g.get("name") for g in rawg_genres if g.get("name")]

                    # --- MOTOR DE TRADUCCIÓN AL VUELO (En Lote) ---
                    if lang != "en":
                        try:
                            translator = GoogleTranslator(source='auto', target=lang)
                            
                            # Juntar la sinopsis y todos los géneros en una sola lista
                            textos_a_traducir = [description[:4500]] + genres_list
                            
                            # Enviar 1 sola petición en lote (batch)
                            textos_traducidos = translator.translate_batch(textos_a_traducir)
                            
                            if textos_traducidos and len(textos_traducidos) > 0:
                                description = textos_traducidos[0]
                                genres_list = textos_traducidos[1:]
                                
                        except Exception as e:
                            print(f"Error en traducción batch: {e}")

                    return {
                        "title": game_info.get("name", game_title),
                        "cover_url": game_info.get("background_image"),
                        "synopsis": description,
                        "release_date": game_info.get("released"),
                        "external_rating": game_info.get("rating"),
                        "genres": genres_list
                    }
    except Exception as e:
        print(f"Error consultando RAWG: {e}")
        
    return fallback_mock_data(game_title)

def fallback_mock_data(game_title: str):
    return {
        "title": game_title,
        "cover_url": "https://via.placeholder.com/200x300?text=Sin+Caratula",
        "synopsis": "No se ha configurado la API de RAWG o no se encontraron datos.",
        "release_date": "Desconocido",
        "external_rating": 0.0,
        "genres": []
    }