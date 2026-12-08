import hmac

from fastapi import Header, HTTPException, Request

import config
from services import users_client


def get_db(request: Request):
    return request.app.state.mongo_db


def get_es(request: Request):
    return request.app.state.es_client


def require_user(authorization: str = Header(default="")) -> dict:
    """Valida el JWT del usuario preguntando al Users Service, que es quien conoce el secreto de firma."""
    if not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Se requiere iniciar sesión (cabecera Authorization: Bearer)")
    try:
        user = users_client.current_user(authorization)
    except users_client.UserServiceError:
        raise HTTPException(status_code=503, detail="No se pudo validar la sesión: Users Service no disponible")
    if user is None:
        raise HTTPException(status_code=401, detail="Token no válido o caducado")
    return {**user, "authorization": authorization}


def require_admin(x_admin_key: str = Header(default="")):
    """Protege los endpoints que escriben en el catálogo o en el histórico de precios."""
    if not config.ADMIN_API_KEY or not hmac.compare_digest(x_admin_key, config.ADMIN_API_KEY):
        raise HTTPException(status_code=401, detail="Se requiere una cabecera X-Admin-Key válida")
