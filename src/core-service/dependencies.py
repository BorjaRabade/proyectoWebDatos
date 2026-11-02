import hmac

from fastapi import Header, HTTPException, Request

import config


def get_db(request: Request):
    return request.app.state.mongo_db


def get_es(request: Request):
    return request.app.state.es_client


def require_admin(x_admin_key: str = Header(default="")):
    """Protege los endpoints que escriben en el catálogo o en el histórico de precios."""
    if not config.ADMIN_API_KEY or not hmac.compare_digest(x_admin_key, config.ADMIN_API_KEY):
        raise HTTPException(status_code=401, detail="Se requiere una cabecera X-Admin-Key válida")
