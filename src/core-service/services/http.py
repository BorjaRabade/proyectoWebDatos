import httpx

import config


def client(**kwargs) -> httpx.Client:
    """Cliente HTTP con timeout y User-Agent identificable para todas las llamadas externas."""
    headers = {"User-Agent": config.HTTP_USER_AGENT, **kwargs.pop("headers", {})}
    return httpx.Client(timeout=config.HTTP_TIMEOUT_SECONDS, headers=headers, follow_redirects=True, **kwargs)
