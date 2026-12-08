import os


def _int_env(name: str, default: int) -> int:
    try:
        return int(os.getenv(name, default))
    except ValueError:
        return default


MONGO_URI = os.getenv("MONGO_URI", "mongodb://localhost:27017/proyectoWB_juegos")
ELASTICSEARCH_URL = os.getenv("ELASTICSEARCH_URL", "http://localhost:9200")
RAWG_API_KEY = os.getenv("RAWG_API_KEY", "")

# Claves de seguridad: ADMIN para endpoints de escritura, INTERNAL para hablar con users-service
ADMIN_API_KEY = os.getenv("ADMIN_API_KEY", "")
INTERNAL_API_KEY = os.getenv("INTERNAL_API_KEY", "")
USERS_SERVICE_URL = os.getenv("USERS_SERVICE_URL", "http://localhost:3001")

# Precios: antigüedad máxima antes de volver a scrapear y periodo del refresco automático
PRICE_TTL_MINUTES = _int_env("PRICE_TTL_MINUTES", 360)
SCRAPE_INTERVAL_MINUTES = _int_env("SCRAPE_INTERVAL_MINUTES", 360)
TRACKED_GAME_DAYS = _int_env("TRACKED_GAME_DAYS", 30)

# Nº de páginas (40 juegos/página) de RAWG que se importan si el catálogo está vacío
SEED_PAGES = _int_env("SEED_PAGES", 2)

# Asistente con LLM (Groq, API compatible con OpenAI). Sin GROQ_API_KEY el asistente responde 503.
GROQ_API_KEY = os.getenv("GROQ_API_KEY", "")
GROQ_MODEL = os.getenv("GROQ_MODEL", "openai/gpt-oss-120b")
GROQ_REASONING_EFFORT = os.getenv("GROQ_REASONING_EFFORT", "low")  # low | medium | high
LLM_TIMEOUT_SECONDS = 45
ASSISTANT_MAX_STEPS = _int_env("ASSISTANT_MAX_STEPS", 6)  # máximo de rondas de herramientas por pregunta
ASSISTANT_RATE_LIMIT_PER_MINUTE = _int_env("ASSISTANT_RATE_LIMIT_PER_MINUTE", 8)  # por usuario

HTTP_USER_AGENT =os.getenv("HTTP_USER_AGENT", "TuScrap/1.0 (academic project; price comparison)")
HTTP_TIMEOUT_SECONDS = 15

SUPPORTED_CURRENCIES = ("EUR", "USD", "GBP")
SUPPORTED_LANGUAGES = ("es", "en", "fr", "de")
