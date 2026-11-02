from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from dependencies import get_db, require_admin
from services import pricing
from services.sources import Offer

router = APIRouter()


class PriceEntryModel(BaseModel):
    """Precio introducido manualmente (p. ej. tiendas físicas sin web scrapeable)."""

    game_id: str = Field(pattern=r"^[a-z0-9][a-z0-9_-]{0,254}$")
    shop: str = Field(min_length=1, max_length=100)
    actual_price: float = Field(gt=0)
    regular_price: Optional[float] = Field(default=None, gt=0)
    format: Literal["Physical", "Digital"]
    edition: str = "Standard"
    currency: Literal["EUR", "USD", "GBP"]
    country: str = Field(pattern=r"^[A-Z]{2}$", description="País de la tienda (ISO alfa-2)")
    url: Optional[str] = None


@router.post("", dependencies=[Depends(require_admin)], summary="Registra un precio manual en el histórico (admin)")
def record_price(price: PriceEntryModel, db=Depends(get_db)):
    if db.games.count_documents({"game_id": price.game_id}, limit=1) == 0:
        raise HTTPException(status_code=404, detail="Juego no encontrado en el catálogo")
    regular = price.regular_price or price.actual_price
    offer = Offer(
        shop=price.shop,
        price=price.actual_price,
        regular_price=regular,
        discount_percent=max(0, round((1 - price.actual_price / regular) * 100)),
        currency=price.currency,
        region=price.country,
        format=price.format,
        edition=price.edition,
        url=price.url,
        source="manual",
    )
    return {"message": "Precio registrado en el histórico", "data": pricing.record_manual_price(db, price.game_id, offer)}
