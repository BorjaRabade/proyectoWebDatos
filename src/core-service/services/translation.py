"""
Traducción de metadatos (sinopsis y géneros) con servicios gratuitos sin API key.

1. Google Translate (no oficial): todos los textos en UNA sola petición para no ser bloqueados.
2. MyMemory como respaldo: máx. ~500 caracteres por petición, así que se trocea por frases
   y la sinopsis se limita a sus primeros párrafos.
El resultado se cachea en MongoDB (catalog.localized), de modo que cada idioma se traduce una vez.
"""
import logging
import re

from deep_translator import GoogleTranslator, MyMemoryTranslator

logger = logging.getLogger(__name__)

SEPARATOR = "\n\n|||\n\n"
GOOGLE_MAX_CHARS = 4500
MYMEMORY_CHUNK = 450
MYMEMORY_MAX_CHARS = 1500
MYMEMORY_LANGS = {"es": "es-ES", "fr": "fr-FR", "de": "de-DE"}


def _truncate(text: str, limit: int) -> str:
    if len(text) <= limit:
        return text
    cut = text[:limit]
    # Cortar en el último fin de frase para no dejar frases a medias
    end = max(cut.rfind(". "), cut.rfind(".\n"))
    return (cut[: end + 1] if end > limit // 2 else cut) + " …"


def _chunks(text: str, size: int) -> list[str]:
    sentences = re.split(r"(?<=[.!?])\s+", text)
    chunks, current = [], ""
    for sentence in sentences:
        while len(sentence) > size:  # frase demasiado larga: se corta en bruto
            chunks.append(sentence[:size])
            sentence = sentence[size:]
        if len(current) + len(sentence) + 1 > size and current:
            chunks.append(current)
            current = sentence
        else:
            current = f"{current} {sentence}".strip()
    if current:
        chunks.append(current)
    return chunks


def _google(texts: list[str], target: str) -> list[str]:
    joined = SEPARATOR.join(texts)
    if len(joined) > GOOGLE_MAX_CHARS:
        texts = [_truncate(texts[0], GOOGLE_MAX_CHARS - len(SEPARATOR.join(texts[1:])) - 50)] + texts[1:]
        joined = SEPARATOR.join(texts)
    translated = GoogleTranslator(source="en", target=target).translate(joined)
    parts = [p.strip() for p in re.split(r"\s*\|\|\|\s*", translated)]
    if len(parts) != len(texts):
        raise ValueError("El separador no se ha conservado en la traducción")
    return parts


def _mymemory(texts: list[str], target: str) -> list[str]:
    translator = MyMemoryTranslator(source="en-GB", target=MYMEMORY_LANGS.get(target, target))
    result = []
    for index, text in enumerate(texts):
        if not text.strip():
            result.append(text)
            continue
        text = _truncate(text, MYMEMORY_MAX_CHARS) if index == 0 else text
        result.append(" ".join(translator.translate(chunk) or chunk for chunk in _chunks(text, MYMEMORY_CHUNK)))
    return result


def translate_texts(texts: list[str], target: str) -> list[str]:
    """Traduce del inglés al idioma destino. Si todos los servicios fallan devuelve los originales."""
    if target == "en" or not any(t.strip() for t in texts):
        return texts
    for name, backend in (("Google", _google), ("MyMemory", _mymemory)):
        try:
            return backend(texts, target)
        except Exception as exc:  # noqa: BLE001
            logger.warning("Traducción con %s fallida (%s): %s", name, target, str(exc)[:120])
    return texts
