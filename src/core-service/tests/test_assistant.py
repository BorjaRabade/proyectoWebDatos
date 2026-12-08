import json
from datetime import datetime, timezone

import httpx
import pytest
from fastapi.testclient import TestClient

import config
from dependencies import get_db, get_es, require_user
from main import app
from routes import ai as ai_routes
from services import assistant, catalog, llm, pricing
from services.rate_limit import SlidingWindowLimiter

USER = {"id": 7, "country": "es", "currency": "EUR", "language": "en", "monthly_budget": 60,
        "authorization": "Bearer token"}


def make_ctx():
    return assistant.ToolContext(db=None, es=None, user=USER, authorization="Bearer token")


def tool_call(name, arguments, call_id="call_1"):
    return {"role": "assistant", "content": None, "tool_calls": [
        {"id": call_id, "type": "function", "function": {"name": name, "arguments": json.dumps(arguments)}}]}


class FakeLLM:
    """Devuelve las respuestas preparadas en orden y guarda lo que recibe en cada llamada."""

    def __init__(self, *responses):
        self.responses = list(responses)
        self.calls = []

    def __call__(self, messages, tools, tool_choice="auto"):
        self.calls.append({"messages": [dict(m) for m in messages], "tools": tools, "tool_choice": tool_choice})
        return self.responses.pop(0)


@pytest.fixture
def fake_catalog(monkeypatch):
    games = [{"game_id": "elden-ring", "title": "Elden Ring", "genres": ["RPG"], "release_date": "2022-02-25",
              "rating": 4.4, "cover_image_url": "https://img/er.jpg"}]
    monkeypatch.setattr(catalog, "genres", lambda es: ["Action", "RPG"])
    monkeypatch.setattr(catalog, "search", lambda db, es, q, genre=None, limit=20: games)
    monkeypatch.setattr(catalog, "get_game", lambda db, es, game_id: games[0] if game_id == "elden-ring" else None)
    return games


# ---------- Bucle del agente ----------

def test_agent_calls_tool_and_answers_with_its_data(fake_catalog):
    fake = FakeLLM(tool_call("search_games", {"query": "eldn ring"}),
                   {"role": "assistant", "content": "**Elden Ring** is in the catalogue."})

    result = assistant.run([{"role": "user", "content": "Do you have Elden Ring?"}], make_ctx(), complete=fake)

    assert result["reply"] == "**Elden Ring** is in the catalogue."
    assert result["tools_used"] == ["search_games"]
    assert result["games"] == [{"game_id": "elden-ring", "title": "Elden Ring", "cover_image_url": "https://img/er.jpg"}]
    # La segunda llamada al modelo incluye el resultado de la herramienta asociado a su tool_call_id
    tool_message = fake.calls[1]["messages"][-1]
    assert tool_message["role"] == "tool" and tool_message["tool_call_id"] == "call_1"
    assert json.loads(tool_message["content"])["results"][0]["game_id"] == "elden-ring"


def test_system_prompt_uses_user_preferences_and_genres_become_an_enum(fake_catalog):
    fake = FakeLLM({"role": "assistant", "content": "Hi"})
    assistant.run([{"role": "user", "content": "Hi"}], make_ctx(), complete=fake)

    system = fake.calls[0]["messages"][0]
    assert system["role"] == "system"
    assert "EUR" in system["content"] and "ES" in system["content"] and "English" in system["content"]
    search_tool = next(t for t in fake.calls[0]["tools"] if t["function"]["name"] == "search_games")
    assert search_tool["function"]["parameters"]["properties"]["genre"]["enum"] == ["Action", "RPG"]


def test_agent_stops_after_max_steps_and_forces_a_final_answer(fake_catalog, monkeypatch):
    monkeypatch.setattr(config, "ASSISTANT_MAX_STEPS", 2)
    fake = FakeLLM(tool_call("search_games", {"query": "a"}), tool_call("search_games", {"query": "b"}),
                   {"role": "assistant", "content": "Final answer"})

    result = assistant.run([{"role": "user", "content": "loop"}], make_ctx(), complete=fake)

    assert result["reply"] == "Final answer"
    assert [c["tool_choice"] for c in fake.calls] == ["auto", "auto", "none"]


def test_referenced_games_ignore_special_spaces_and_duplicates():
    ctx = make_ctx()
    ctx.remember({"game_id": "elden-ring", "title": "Elden Ring"})
    ctx.remember({"game_id": "elden-ring-2", "title": "ELDEN RING"})
    ctx.remember({"game_id": "hades", "title": "Hades"})

    games = assistant._referenced_games(ctx, "**Elden Ring** costs 48 EUR")

    assert [g["game_id"] for g in games] == ["elden-ring"]


def test_referenced_games_skip_titles_only_contained_in_longer_ones():
    ctx = make_ctx()
    ctx.remember({"game_id": "skyrim", "title": "The Elder Scrolls V: Skyrim"})
    ctx.remember({"game_id": "skyrim-se", "title": "The Elder Scrolls V: Skyrim Special Edition"})

    games = assistant._referenced_games(ctx, "Buy **The Elder Scrolls V: Skyrim Special Edition** for 30 EUR")

    assert [g["game_id"] for g in games] == ["skyrim-se"]


def test_empty_reply_is_an_llm_error(fake_catalog):
    with pytest.raises(llm.LLMError):
        assistant.run([{"role": "user", "content": "?"}], make_ctx(), complete=FakeLLM({"content": "  "}))


def test_bad_tool_calls_are_returned_to_the_model_as_errors(fake_catalog):
    ctx = make_ctx()
    assert "error" in assistant.execute_tool(ctx, "delete_everything", "{}")
    assert "error" in assistant.execute_tool(ctx, "search_games", "not json")
    assert "error" in assistant.execute_tool(ctx, "search_games", json.dumps({"unexpected": 1}))
    assert "search_games first" in assistant.execute_tool(ctx, "get_game_prices", json.dumps({"game_id": "nope"}))["error"]


# ---------- Herramientas ----------

def test_price_history_statistics(fake_catalog, monkeypatch):
    def capture(day, price, edition="Standard", shop="Steam"):
        return {"capture_date": datetime(2026, 11, day, tzinfo=timezone.utc), "converted_price": price,
                "edition": edition, "shop": shop}

    monkeypatch.setattr(pricing, "get_offers", lambda *args, **kwargs: [])
    monkeypatch.setattr(pricing, "best_offer", lambda offers: {
        "converted_price": 29.99, "shop": "GOG", "edition": "Standard", "format": "Digital", "discount_percent": 50})
    monkeypatch.setattr(pricing, "history", lambda *args, **kwargs: [
        capture(1, 59.99), capture(5, 29.99, shop="GOG"), capture(6, 99.99, edition="Deluxe"), capture(9, 39.99)])

    result = assistant.get_price_history(make_ctx(), "elden-ring")

    assert result["tracked_since"] == "2026-11-01"
    assert result["captures"] == 3  # la edición Deluxe no se mezcla con la estándar
    assert result["lowest"] == {"price": 29.99, "shop": "GOG", "date": "2026-11-05"}
    assert result["highest"]["price"] == 59.99
    assert result["current_is_lowest_seen"] is True


def test_optimizer_tool_needs_a_budget(monkeypatch):
    ctx = assistant.ToolContext(db=None, es=None, user={**USER, "monthly_budget": 0}, authorization="Bearer token")
    assert "budget" in assistant.execute_tool(ctx, "optimize_my_wishlist", "{}")["error"]


# ---------- Cliente de Groq ----------

REAL_HTTPX_CLIENT = httpx.Client


def use_transport(monkeypatch, handler):
    monkeypatch.setattr(llm.httpx, "Client", lambda **kwargs: REAL_HTTPX_CLIENT(transport=httpx.MockTransport(handler)))
    monkeypatch.setattr(config, "GROQ_API_KEY", "test-key")


def test_llm_client_sends_openai_compatible_request(monkeypatch):
    seen = {}

    def handler(request):
        seen["auth"] = request.headers["Authorization"]
        seen["body"] = json.loads(request.content)
        return httpx.Response(200, json={"choices": [{"message": {"role": "assistant", "content": "ok"}}]})

    use_transport(monkeypatch, handler)
    message = llm.chat_completion([{"role": "user", "content": "hi"}], tools=[{"type": "function"}])

    assert message["content"] == "ok"
    assert seen["auth"] == "Bearer test-key"
    assert seen["body"]["model"] == config.GROQ_MODEL
    assert seen["body"]["tool_choice"] == "auto" and seen["body"]["include_reasoning"] is False


def test_llm_client_waits_on_short_rate_limits_and_gives_up_on_long_ones(monkeypatch):
    waits = []
    monkeypatch.setattr(llm.time, "sleep", waits.append)
    responses = [httpx.Response(429, headers={"retry-after": "2.5"}),
                 httpx.Response(200, json={"choices": [{"message": {"content": "after waiting"}}]})]
    use_transport(monkeypatch, lambda request: responses.pop(0))
    assert llm.chat_completion([{"role": "user", "content": "hi"}])["content"] == "after waiting"
    assert waits == [2.5]

    use_transport(monkeypatch, lambda request: httpx.Response(429, headers={"retry-after": "30"}))
    with pytest.raises(llm.LLMRateLimited) as error:
        llm.chat_completion([{"role": "user", "content": "hi"}])
    assert error.value.retry_after == 30
    assert waits == [2.5]  # una espera larga no bloquea la petición


def test_llm_client_retries_tool_use_failed(monkeypatch):

    attempts = []

    def flaky(request):
        attempts.append(1)
        if len(attempts) == 1:
            return httpx.Response(400, json={"error": {"code": "tool_use_failed"}})
        return httpx.Response(200, json={"choices": [{"message": {"content": "second try"}}]})

    use_transport(monkeypatch, flaky)
    assert llm.chat_completion([{"role": "user", "content": "hi"}])["content"] == "second try"
    assert len(attempts) == 2


# ---------- Limitador ----------

def test_sliding_window_limiter():
    now = [0.0]
    limiter = SlidingWindowLimiter(2, window_seconds=60, clock=lambda: now[0])
    assert limiter.retry_after("u") == 0
    assert limiter.retry_after("u") == 0
    assert limiter.retry_after("u") > 0
    assert limiter.retry_after("other") == 0
    now[0] = 61
    assert limiter.retry_after("u") == 0


# ---------- Endpoint ----------

client = TestClient(app)
QUESTION = {"messages": [{"role": "user", "content": "What should I buy?"}]}


@pytest.fixture
def logged_in(monkeypatch):
    app.dependency_overrides[require_user] = lambda: USER
    app.dependency_overrides[get_db] = lambda: None
    app.dependency_overrides[get_es] = lambda: None
    monkeypatch.setattr(config, "GROQ_API_KEY", "test-key")
    monkeypatch.setattr(ai_routes, "assistant_limiter", SlidingWindowLimiter(100))
    yield
    app.dependency_overrides.clear()


def test_assistant_requires_login():
    assert client.post("/api/v1/ai/assistant", json=QUESTION).status_code == 401


def test_assistant_returns_503_without_groq_key(logged_in, monkeypatch):
    monkeypatch.setattr(config, "GROQ_API_KEY", "")
    assert client.post("/api/v1/ai/assistant", json=QUESTION).status_code == 503


def test_assistant_validates_the_conversation(logged_in):
    last_from_assistant = {"messages": [{"role": "user", "content": "hi"}, {"role": "assistant", "content": "hello"}]}
    assert client.post("/api/v1/ai/assistant", json=last_from_assistant).status_code == 422
    assert client.post("/api/v1/ai/assistant", json={"messages": [{"role": "system", "content": "x"}]}).status_code == 422
    assert client.post("/api/v1/ai/assistant", json={"messages": [{"role": "user", "content": "x" * 2001}]}).status_code == 422


def test_assistant_answers_and_is_rate_limited(logged_in, monkeypatch):
    monkeypatch.setattr(assistant, "run", lambda history, ctx: {"reply": "Buy it", "tools_used": [], "games": []})
    monkeypatch.setattr(ai_routes, "assistant_limiter", SlidingWindowLimiter(1))

    first = client.post("/api/v1/ai/assistant", json=QUESTION)
    assert first.status_code == 200 and first.json()["reply"] == "Buy it"
    second = client.post("/api/v1/ai/assistant", json=QUESTION)
    assert second.status_code == 429 and "Retry-After" in second.headers


def test_assistant_maps_llm_failures(logged_in, monkeypatch):
    def failing(history, ctx):
        raise llm.LLMError("down")

    monkeypatch.setattr(assistant, "run", failing)
    assert client.post("/api/v1/ai/assistant", json=QUESTION).status_code == 502
