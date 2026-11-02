import pytest
from fastapi.testclient import TestClient

from dependencies import get_db, get_es
from main import app

# Sin "with TestClient(...)" no se ejecuta el lifespan, así que no hace falta Mongo ni Elasticsearch
client = TestClient(app)


@pytest.fixture
def no_databases():
    """Sustituye Mongo/Elasticsearch para probar la validación sin infraestructura."""
    app.dependency_overrides[get_db] = lambda: None
    app.dependency_overrides[get_es] = lambda: None
    yield
    app.dependency_overrides.clear()


VALID_PRICE = {"game_id": "elden-ring", "shop": "GAME", "actual_price": 39.95, "format": "Physical",
               "currency": "EUR", "country": "ES"}


def test_health():
    assert client.get("/api/v1/games/health").json()["status"] == "OK"


def test_write_endpoints_require_admin_key():
    assert client.post("/api/v1/prices", json=VALID_PRICE).status_code == 401
    assert client.post("/api/v1/games", json={"game_id": "x", "title": "X"}).status_code == 401
    assert client.post("/api/v1/scraper/trigger/elden-ring").status_code == 401
    assert client.post("/api/v1/prices", json=VALID_PRICE, headers={"X-Admin-Key": "mala"}).status_code == 401


def test_manual_price_is_validated(no_databases):
    headers = {"X-Admin-Key": "test-admin-key"}
    for invalid in ({"format": "Fisico"}, {"actual_price": -1}, {"country": "spain"}, {"currency": "JPY"}):
        assert client.post("/api/v1/prices", json={**VALID_PRICE, **invalid}, headers=headers).status_code == 422


def test_manual_price_for_unknown_game_returns_404():
    class EmptyGames:
        def count_documents(self, *args, **kwargs):
            return 0

    class FakeDb:
        games = EmptyGames()

    app.dependency_overrides[get_db] = lambda: FakeDb()
    try:
        response = client.post("/api/v1/prices", json=VALID_PRICE, headers={"X-Admin-Key": "test-admin-key"})
        assert response.status_code == 404
    finally:
        app.dependency_overrides.clear()


def test_budget_optimizer_validates_body(no_databases):
    assert client.post("/api/v1/ai/budget-optimizer", json={"budget": -5, "items": []}).status_code == 422
