import json
import uuid
from typing import Any

from app.core.redis import redis_client

CACHE_TTL_SECONDS = 300  # 5 minutes


def env_flags_cache_key(env_id: uuid.UUID) -> str:
    return f"env:{env_id}:flags"


async def get_cached_env_flags(env_id: uuid.UUID) -> dict[str, Any] | None:
    raw = await redis_client.get(env_flags_cache_key(env_id))
    return json.loads(raw) if raw else None


async def set_cached_env_flags(env_id: uuid.UUID, payload: dict[str, Any]) -> None:
    await redis_client.setex(
        env_flags_cache_key(env_id),
        CACHE_TTL_SECONDS,
        json.dumps(payload),
    )


async def invalidate_env_flags_cache(env_id: uuid.UUID) -> None:
    await redis_client.delete(env_flags_cache_key(env_id))