from services.sources import cheapshark, steam

STEAM_HTML = """
<html><head><meta itemprop="priceCurrency" content="EUR"></head><body>
<div id="appHubAppName" class="apphub_AppName">Cyberpunk 2077</div>
<div class="game_area_purchase_game">
  <h2 class="title">Buy Cyberpunk 2077</h2>
  <div class="discount_block" data-price-final="2999">
    <div class="discount_pct">-50%</div>
    <div class="discount_final_price">29,99€</div>
  </div>
</div>
<div class="game_area_purchase_game">
  <h2 class="title">Buy Cyberpunk 2077: Ultimate Edition</h2>
  <div class="game_purchase_price price" data-price-final="8999">89,99€</div>
</div>
<div class="game_area_purchase_game">
  <h2 class="title">Play Demo</h2>
</div>
</body></html>
"""


def test_steam_parser_extracts_editions_prices_and_discounts():
    offers = steam.parse_store_page(STEAM_HTML, "1091500", "es")
    assert [(o.edition, o.price, o.discount_percent) for o in offers] == [
        ("Standard", 29.99, 50),
        ("Cyberpunk 2077: Ultimate Edition", 89.99, 0),
    ]
    standard = offers[0]
    assert standard.currency == "EUR"
    assert standard.region == "ES"
    assert standard.regular_price == 59.98
    assert standard.url == "https://store.steampowered.com/app/1091500/"


def test_steam_parser_normalizes_standard_edition_name():
    html = STEAM_HTML.replace("Buy Cyberpunk 2077</h2>", "Buy Cyberpunk 2077 Standard Edition</h2>")
    assert steam.parse_store_page(html, "1091500", "es")[0].edition == "Standard"


def test_steam_parser_skips_bundles_and_strips_base_title_prefix():
    html = STEAM_HTML.replace(
        "Buy Cyberpunk 2077: Ultimate Edition</h2>", "Buy Cyberpunk 2077 - Phantom Pack</h2>"
    ).replace("</body>", """
<div class="game_area_purchase_game">
  <h2 class="title">Buy Cyberpunk Collection BUNDLE (?)</h2>
  <div data-price-final="9999"></div>
</div></body>""")
    assert [o.edition for o in steam.parse_store_page(html, "1091500", "es")] == ["Standard", "Phantom Pack"]


def test_steam_parser_returns_nothing_without_price_currency():
    assert steam.parse_store_page("<html><body>Free to play</body></html>", "1", "es") == []


def test_cheapshark_deals_skip_steam_and_unknown_stores():
    data = {"deals": [
        {"storeID": "1", "dealID": "s", "price": "59.99", "retailPrice": "59.99", "savings": "0"},
        {"storeID": "7", "dealID": "abc%3D", "price": "17.99", "retailPrice": "59.99", "savings": "70.01"},
        {"storeID": "999", "dealID": "x", "price": "1", "retailPrice": "1", "savings": "0"},
    ]}
    offers = cheapshark.parse_deals(data, {"1": "Steam", "7": "GOG"})
    assert len(offers) == 1
    gog = offers[0]
    assert (gog.shop, gog.price, gog.currency, gog.region, gog.discount_percent) == ("GOG", 17.99, "USD", "GLOBAL", 70)
    assert gog.url.endswith("dealID=abc%3D")
