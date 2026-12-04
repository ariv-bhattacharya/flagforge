import time
import uuid
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Header, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.redis import redis_client
from app.core.security import hash_api_key
from app.models.models import ApiKey, Flag, FlagEnvConfig
from app.schemas.evaluate import EvaluateRequest, EvaluateResponse, FlagEvalResult
from app.services.cache import get_cached_env_flags, set_cached_env_flags
from app.services.evaluator import evaluate_flag

router = APIRouter(prefix="/v1", tags=["evaluation-plane"])

API_KEY_CACHE_TTL = 300


async def _resolve_env_id(
    raw_api_key: str,
    db: AsyncSession,
    bypass_cache: bool,
) -> uuid.UUID:
    key_hash = hash_api_key(raw_api_key)
    cache_key = f"apikey:{key_hash}"

    if not bypass_cache:
        cached_env_id = await redis_client.get(cache_key)
        if cached_env_id:
            return uuid.UUID(cached_env_id)

    result = await db.execute(
        select(ApiKey).where(ApiKey.key_hash == key_hash, ApiKey.revoked_at.is_(None))
    )
    api_key = result.scalar_one_or_none()
    if not api_key:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or revoked API key",
        )

    if not bypass_cache:
        await redis_client.setex(cache_key, API_KEY_CACHE_TTL, str(api_key.env_id))

    return api_key.env_id


async def _load_env_flags_from_db(env_id: uuid.UUID, db: AsyncSession) -> dict[str, Any]:
    result = await db.execute(
        select(Flag, FlagEnvConfig)
        .join(FlagEnvConfig, FlagEnvConfig.flag_id == Flag.id)
        .where(FlagEnvConfig.env_id == env_id)
    )
    flags_map: dict[str, Any] = {}
    for flag, cfg in result.all():
        flags_map[flag.key] = {
            "key": flag.key,
            "type": flag.type,
            "enabled": cfg.enabled,
            "rollout_percentage": cfg.rollout_percentage,
            "variants_json": cfg.variants_json,
            "targeting_rules_json": cfg.targeting_rules_json,
        }
    return flags_map


@router.post("/evaluate", response_model=EvaluateResponse)
async def evaluate_flags(
    payload: EvaluateRequest,
    x_api_key: Annotated[str, Header(alias="X-API-Key")],
    db: Annotated[AsyncSession, Depends(get_db)],
    bypass_cache: bool = Query(default=False, description="Force direct Postgres read for benchmarking"),
):
    started = time.perf_counter()

    env_id = await _resolve_env_id(x_api_key, db, bypass_cache)

    cache_status = "BYPASS"
    env_flags: dict[str, Any] | None = None

    if not bypass_cache:
        env_flags = await get_cached_env_flags(env_id)
        if env_flags is not None:
            cache_status = "HIT"

    if env_flags is None:
        env_flags = await _load_env_flags_from_db(env_id, db)
        if not bypass_cache:
            await set_cached_env_flags(env_id, env_flags)
            cache_status = "MISS"

    target_keys = payload.flag_keys if payload.flag_keys is not None else list(env_flags.keys())
    evaluated: dict[str, FlagEvalResult] = {}

    for key in target_keys:
        flag_data = env_flags.get(key)
        if not flag_data:
            evaluated[key] = FlagEvalResult(
                flag_key=key, enabled=False, variant=False, reason="not_found", bucket=None
            )
        else:
            evaluated[key] = FlagEvalResult(
                **evaluate_flag(flag_data, payload.user_id, payload.attributes)
            )

    latency_ms = round((time.perf_counter() - started) * 1000, 2)
    return EvaluateResponse(
        environment_id=env_id,
        cache_status=cache_status,
        latency_ms=latency_ms,
        flags=evaluated,
    )