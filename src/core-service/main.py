import os
from fastapi import FastAPI
from pymongo import MongoClient
from elasticsearch import Elasticsearch

#Importar las rutas
from routes.games import router as games_router
from routes.prices import router as prices_router
from routes.scraper import router as scraper_router
from routes.metadata import router as metadata_router

app = FastAPI(title="Core & AI Engine Service")

MONGO_URI = os.getenv("MONGO_URI", "mongodb://localhost:27017/proyectoWB_juegos")
ELASTICSEARCH_URL = os.getenv("ELASTICSEARCH_URL", "http://localhost:9200")

@app.on_event("startup")
def startup_db_client():
    #MongoDB
    mongo_client = MongoClient(MONGO_URI, serverSelectionTimeoutMS=5000)
    app.state.mongo_client = mongo_client
    app.state.mongo_db = mongo_client.get_database()
    print("✅ Conectado a MongoDB")

    #ElasticSearch
    es_client = Elasticsearch(ELASTICSEARCH_URL)
    app.state.es_client = es_client
    if es_client.ping():
        print("✅ Conectado a ElasticSearch")

@app.on_event("shutdown")
def shutdown_db_client():
    app.state.mongo_client.close()
    app.state.es_client.close()

#Registrar los routers
app.include_router(games_router, prefix="/api/v1/games", tags=["Juegos"])
app.include_router(prices_router, prefix="/api/v1/prices", tags=["Precios"])
app.include_router(scraper_router, prefix="/api/v1/scraper", tags=["Scraper"])
app.include_router(metadata_router, prefix="/api/v1/metadata", tags=["Metadatos Externos"])

@app.get("/api/v1/games/health")
def health_check():
    return {"status": "OK", "message": "Core Service operativo"}