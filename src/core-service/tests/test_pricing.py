from datetime import datetime, timedelta, timezone

import pytest

from services import currency, pricing

RATES = {"EUR": 1.0, "USD": 1.10, "GBP": 0.85}


@pytest.fixture(autouse=True)
def fixed_rates(monkeypatch):
    monkeypatch.setattr(currency, "rates_from_eur", lambda: RATES)


def test_convert_uses_eur_as_pivot():
    assert currency.convert(11.0, "USD", "EUR", RATES) == 10.0
    assert currency.convert(10.0, "EUR", "GBP", RATES) == 8.5
    assert currency.convert(10.0, "EUR", "EUR", RATES) == 10.0
    assert currency.convert(10.0, "JPY", "EUR", RATES) is None


def test_with_conversion_sorts_by_price_in_user_currency():
    offers = [
        {"shop": "Steam", "price": 20.0, "currency": "EUR"},
        {"shop": "GOG", "price": 11.0, "currency": "USD"},  # 10 €
        {"shop": "Raro", "price": 1.0, "currency": "JPY"},  # no convertible -> al final
    ]
    result = pricing.with_conversion(offers, "EUR")
    assert [o["shop"] for o in result] == ["GOG", "Steam", "Raro"]
    assert result[0]["converted_price"] == 10.0


def test_best_offers_by_currency_reports_every_supported_currency():
    offers = [{"shop": "GOG", "price": 11.0, "currency": "USD", "url": "u"},
              {"shop": "Steam", "price": 12.0, "currency": "EUR", "url": "s"}]
    best = pricing.best_offers_by_currency(offers)
    assert best["EUR"] == {"price": 10.0, "shop": "GOG", "url": "u"}
    assert best["USD"]["price"] == 11.0
    assert best["GBP"]["price"] == 8.5


def test_is_stale_respects_ttl():
    now = datetime.now(timezone.utc)
    assert pricing.is_stale({}, "ES")
    assert not pricing.is_stale({"prices_updated_at": {"ES": now}}, "ES")
    assert pricing.is_stale({"prices_updated_at": {"ES": now - timedelta(days=2)}}, "ES")
    assert pricing.is_stale({"prices_updated_at": {"US": now}}, "ES")
