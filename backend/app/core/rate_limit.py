import time
from collections import defaultdict, deque
from threading import Lock
from fastapi import HTTPException, Request


class SlidingWindowRateLimiter:
    def __init__(self, max_requests: int = 60, window_seconds: int = 60) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def check(self, key: str) -> None:
        now = time.monotonic()
        cutoff = now - self.window_seconds
        with self._lock:
            q = self._hits[key]
            while q and q[0] < cutoff:
                q.popleft()
            if len(q) >= self.max_requests:
                raise HTTPException(
                    status_code=429,
                    detail="Too many requests. Please try again shortly.",
                )
            q.append(now)


public_share_rate_limiter = SlidingWindowRateLimiter(
    max_requests=60, window_seconds=60
)


def rate_limit_public_share(request: Request) -> None:
    client_ip = request.client.host if request.client else "unknown"
    public_share_rate_limiter.check(client_ip)
