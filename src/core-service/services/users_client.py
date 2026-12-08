"""
Llamadas al Users Service en nombre del usuario: se reenvía su JWT, de modo que el Core no
necesita conocer el secreto de firma y el Users Service sigue siendo el único que lo valida.
"""
from typing import Optional

import httpx

import config

TIMEOUT_SECONDS = 8


class UserServiceError(Exception):
    """El Users Service no ha respondido correctamente."""


def _get(path: str, authorization: str) -> httpx.Response:
    try:
        with httpx.Client(timeout=TIMEOUT_SECONDS) as client:
            return client.get(f"{config.USERS_SERVICE_URL}{path}", headers={"Authorization": authorization})
    except httpx.HTTPError as exc:
        raise UserServiceError(str(exc)) from exc


def current_user(authorization: str) -> Optional[dict]:
    """Devuelve el usuario del token (país, moneda, idioma...) o None si el token no es válido."""
    response = _get("/api/v1/auth/me", authorization)
    if response.status_code in (401, 403, 404):
        return None
    if response.status_code != 200:
        raise UserServiceError(f"HTTP {response.status_code}")
    return response.json()


def wishlist(authorization: str) -> list[dict]:
    """Wishlist del usuario ordenada por prioridad, con su mejor precio actual."""
    response = _get("/api/v1/users/me/wishlist", authorization)
    if response.status_code != 200:
        raise UserServiceError(f"HTTP {response.status_code}")
    return response.json()
