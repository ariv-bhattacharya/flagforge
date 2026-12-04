import time
from typing import Any

import httpx


class FlagForgeClient:
    def __init__(
        self,
        api_key: str,
        base_url: str = "http://127.0.0.1:8000",
        ttl_seconds: float = 10.0,
        timeout_seconds: float = 2.0,
    ) -> None:
        self.api_key = api_key
        self.base_url = base_url.rstrip("/")
        self.ttl_seconds = ttl_seconds
        self.timeout_seconds = timeout_seconds
        self._cache: dict[tuple[str, str], tuple[float, dict[str, Any]]] = {}

    def evaluate(
        self,
        user_id: str,
        attributes: dict[str, Any] | None = None,
        flag_keys: list[str] | None = None,
    ) -> dict[str, Any]:
        attrs = attributes or {}
        cache_key = (user_id, str(sorted(attrs.items())))
        now = time.monotonic()

        cached = self._cache.get(cache_key)
        if cached and (now - cached[0]) < self.ttl_seconds:
            return cached[1]

        try:
            with httpx.Client(timeout=self.timeout_seconds) as client:
                resp = client.post(
                    f"{self.base_url}/v1/evaluate",
                    headers={"X-API-Key": self.api_key},
                    json={
                        "user_id": user_id,
                        "attributes": attrs,
                        "flag_keys": flag_keys,
                    },
                )
                resp.raise_for_status()
                flags = resp.json().get("flags", {})
                self._cache[cache_key] = (now, flags)
                return flags
        except httpx.HTTPError:
            # Return last known cached value if stale, else empty map (safe default)
            return cached[1] if cached else {}

    def is_enabled(
        self,
        flag_key: str,
        user_id: str,
        attributes: dict[str, Any] | None = None,
        default: bool = False,
    ) -> bool:
        flags = self.evaluate(user_id=user_id, attributes=attributes, flag_keys=[flag_key])
        entry = flags.get(flag_key)
        if not entry:
            return default
        return bool(entry.get("enabled", default))