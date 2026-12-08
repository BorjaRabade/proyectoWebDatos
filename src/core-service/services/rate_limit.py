"""
Limitador de peticiones en memoria con ventana deslizante.
Protege la cuota del LLM; con varias réplicas del servicio habría que usar un almacén compartido (Redis).
"""
import threading
import time
from collections import defaultdict, deque


class SlidingWindowLimiter:
    def __init__(self, max_requests: int, window_seconds: float = 60, clock=time.monotonic):
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._clock = clock
        self._hits: dict[str, deque] = defaultdict(deque)
        self._lock = threading.Lock()

    def retry_after(self, key: str) -> int:
        """Registra la petición y devuelve 0 si se permite, o los segundos que hay que esperar si no."""
        now = self._clock()
        with self._lock:
            hits = self._hits[key]
            while hits and now - hits[0] >= self.window_seconds:
                hits.popleft()
            if len(hits) >= self.max_requests:
                return max(1, int(self.window_seconds - (now - hits[0])) + 1)
            hits.append(now)
            return 0
