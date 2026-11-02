"""
Scraper de la tienda de Steam (HTML + BeautifulSoup).

Se descarga la ficha pública del juego con el país del usuario (parámetro cc) para obtener
el precio regional y todas las ediciones a la venta (Standard, Deluxe, Ultimate...).
"""
import logging
import re

from bs4 import BeautifulSoup

from services import http
from services.sources import Offer

logger = logging.getLogger(__name__)

STORE_URL = "https://store.steampowered.com/app/{app_id}/"
# Cookies que evitan la página intermedia de verificación de edad
AGE_GATE_COOKIES = {"birthtime": "0", "lastagecheckage": "1-0-1970", "wants_mature_content": "1"}
BROWSER_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36"
BUY_PREFIX_RE = re.compile(r"^(Buy|Pre-Purchase|Pre-order)\s+", re.IGNORECASE)
BUNDLE_RE = re.compile(r"\bbundle\b", re.IGNORECASE)


def parse_store_page(html: str, app_id: str, country: str) -> list[Offer]:
    """Extrae las ofertas de la ficha de Steam. Separado de la descarga para poder testearlo."""
    soup = BeautifulSoup(html, "html.parser")
    currency_tag = soup.select_one('meta[itemprop="priceCurrency"]')
    if currency_tag is None:
        return []  # juego gratuito, no disponible en la región o página de error
    currency = currency_tag.get("content", "").upper()
    base_title = (soup.select_one("#appHubAppName") or soup.select_one(".apphub_AppName"))
    base_title = base_title.get_text(strip=True) if base_title else ""

    offers: list[Offer] = []
    seen_editions: set[str] = set()
    for block in soup.select("div.game_area_purchase_game"):
        price_tag = block.select_one("[data-price-final]")
        if price_tag is None:
            continue
        try:
            price = int(price_tag["data-price-final"]) / 100
        except (KeyError, ValueError):
            continue
        if price <= 0:
            continue

        heading = block.select_one("h2.title, h1")
        edition = BUY_PREFIX_RE.sub("", heading.get_text(" ", strip=True)) if heading else base_title
        # Los bundles (packs con otros juegos) no son ediciones del juego: se descartan
        if BUNDLE_RE.search(edition) or any("bundle" in cls for cls in block.get("class", [])):
            continue
        edition = edition.strip("“”\"' ") or "Standard"
        if base_title and edition.casefold().startswith(f"{base_title} - ".casefold()):
            edition = edition[len(base_title) + 3:]
        if edition.casefold() in (base_title.casefold(), f"{base_title} standard edition".casefold(), "standard edition"):
            edition = "Standard"
        if edition in seen_editions:
            continue
        seen_editions.add(edition)

        discount = 0
        discount_tag = block.select_one(".discount_pct")
        if discount_tag:
            digits = re.sub(r"\D", "", discount_tag.get_text())
            discount = int(digits) if digits else 0
        regular = round(price / (1 - discount / 100), 2) if 0 < discount < 100 else price

        offers.append(Offer(
            shop="Steam",
            price=price,
            regular_price=regular,
            discount_percent=discount,
            currency=currency,
            region=country.upper(),
            edition=edition,
            url=STORE_URL.format(app_id=app_id),
            source="steam-scraper",
        ))
    return offers


def scrape(app_id: str, country: str) -> list[Offer]:
    url = STORE_URL.format(app_id=app_id)
    with http.client(headers={"User-Agent": BROWSER_UA, "Accept-Language": "en-US,en;q=0.8"}, cookies=AGE_GATE_COOKIES) as c:
        response = c.get(url, params={"cc": country.lower(), "l": "english"})
        response.raise_for_status()
        if f"/app/{app_id}" not in str(response.url):
            logger.info("Steam redirigió %s a %s (no disponible en %s)", app_id, response.url, country)
            return []
        return parse_store_page(response.text, app_id, country)
