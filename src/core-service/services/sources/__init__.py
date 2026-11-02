from dataclasses import asdict, dataclass
from typing import Optional

GLOBAL_REGION = "GLOBAL"


@dataclass
class Offer:
    """Precio de un juego en una tienda concreta, tal y como se captura de la fuente."""

    shop: str
    price: float
    currency: str
    region: str  # código ISO del país o GLOBAL si la tienda no depende del país
    format: str = "Digital"  # "Digital" | "Physical"
    edition: str = "Standard"
    regular_price: Optional[float] = None
    discount_percent: int = 0
    url: Optional[str] = None
    source: str = "manual"

    def to_dict(self) -> dict:
        return asdict(self)
