import asyncio
import logging
from contextlib import asynccontextmanager

from elasticsearch import Elasticsearch
from fastapi import FastAPI
from fastapi.concurrency import run_in_threadpool
from pymongo import MongoClient

import config
from routes.ai import router as ai_router
from routes.games import router as games_router
from routes.prices import router as prices_router
from routes.scraper import router as scraper_router
from services import catalog, scheduler

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
logger = logging.getLogger("core-service")


@asynccontextmanager
async def lifespan(app: FastAPI):
    # MongoDB (tz_aware para trabajar siempre con fechas UTC con zona)
    mongo_client = MongoClient(config.MONGO_URI, serverSelectionTimeoutMS=5000, tz_aware=True)
    mongo_client.admin.command("ping")
    app.state.mongo_client = mongo_client
    app.state.mongo_db = mongo_client.get_database()
    logger.info("✅ Conectado a MongoDB")

    # ElasticSearch
    es_client = Elasticsearch(config.ELASTICSEARCH_URL, request_timeout=30)
    if not es_client.ping():
        raise RuntimeError(f"Elasticsearch no responde en {config.ELASTICSEARCH_URL}")
    app.state.es_client = es_client
    logger.info("✅ Conectado a ElasticSearch")

    catalog.ensure_indexes(app.state.mongo_db, es_client)
    # El seed y el scheduler corren en segundo plano para no retrasar el arranque
    seed_task = asyncio.create_task(run_in_threadpool(catalog.seed_if_empty, app.state.mongo_db, es_client, config.SEED_PAGES))
    scheduler_task = (asyncio.create_task(scheduler.run_forever(app.state.mongo_db))
                      if config.SCRAPE_INTERVAL_MINUTES > 0 else None)
    yield

    for task in (seed_task, scheduler_task):
        if task:
            task.cancel()
    mongo_client.close()
    es_client.close()


app = FastAPI(title="Core & AI Engine Service", lifespan=lifespan)


# Health check registrado antes del router de juegos para que /{game_id} no lo capture
@app.get("/api/v1/games/health", tags=["Juegos"])
def health_check():
    return {"status": "OK", "message": "Core Service operativo"}


app.include_router(games_router, prefix="/api/v1/games", tags=["Juegos"])
app.include_router(prices_router, prefix="/api/v1/prices", tags=["Precios"])
app.include_router(scraper_router, prefix="/api/v1/scraper", tags=["Scraper"])
app.include_router(ai_router, prefix="/api/v1/ai", tags=["AI Engine"])
