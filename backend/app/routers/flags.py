import uuid
from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.database import get_db
from app.core.deps import require_org_role
from app.core.security import generate_api_key
from app.models.models import (
    ApiKey,
    AuditLog,
    Environment,
    Flag,
    FlagEnvConfig,
    Membership,
)
from app.schemas.flags import (
    ApiKeyCreatedResponse,
    ApiKeyCreateRequest,
    ApiKeyOut,
    AuditLogOut,
    EnvironmentOut,
    FlagCreateRequest,
    FlagEnvConfigOut,
    FlagEnvConfigUpdateRequest,
    FlagOut,
)
from app.services.audit import record_audit_log
from app.services.cache import invalidate_env_flags_cache

router = APIRouter(prefix="/v1/orgs/{org_id}", tags=["control-plane"])


@router.get("/environments", response_model=list[EnvironmentOut])
async def list_environments(
    org_id: uuid.UUID,
    _member: Annotated[Membership, Depends(require_org_role("admin", "editor", "viewer"))],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    result = await db.execute(select(Environment).where(Environment.org_id == org_id))
    return result.scalars().all()


@router.post(
    "/environments/{env_id}/api-keys",
    response_model=ApiKeyCreatedResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_api_key(
    org_id: uuid.UUID,
    env_id: uuid.UUID,
    payload: ApiKeyCreateRequest,
    member: Annotated[Membership, Depends(require_org_role("admin", "editor"))],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    env_res = await db.execute(
        select(Environment).where(Environment.id == env_id, Environment.org_id == org_id)
    )
    env = env_res.scalar_one_or_none()
    if not env:
        raise HTTPException(status_code=404, detail="Environment not found")

    raw_key, prefix, key_hash = generate_api_key(env.key)
    api_key = ApiKey(env_id=env.id, name=payload.name, key_prefix=prefix, key_hash=key_hash)
    db.add(api_key)
    await db.flush()

    record_audit_log(
        db,
        org_id=org_id,
        actor_user_id=member.user_id,
        action="api_key.created",
        resource_type="api_key",
        resource_id=str(api_key.id),
        after_state={"name": api_key.name, "env": env.key, "prefix": prefix},
    )
    await db.commit()
    await db.refresh(api_key)

    return ApiKeyCreatedResponse(
        id=api_key.id,
        name=api_key.name,
        key_prefix=api_key.key_prefix,
        revoked_at=api_key.revoked_at,
        created_at=api_key.created_at,
        raw_key=raw_key,
    )


@router.get("/environments/{env_id}/api-keys", response_model=list[ApiKeyOut])
async def list_api_keys(
    org_id: uuid.UUID,
    env_id: uuid.UUID,
    _member: Annotated[Membership, Depends(require_org_role("admin", "editor", "viewer"))],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    result = await db.execute(
        select(ApiKey)
        .join(Environment)
        .where(ApiKey.env_id == env_id, Environment.org_id == org_id)
    )
    return result.scalars().all()


@router.delete("/environments/{env_id}/api-keys/{key_id}", status_code=status.HTTP_204_NO_CONTENT)
async def revoke_api_key(
    org_id: uuid.UUID,
    env_id: uuid.UUID,
    key_id: uuid.UUID,
    member: Annotated[Membership, Depends(require_org_role("admin"))],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    result = await db.execute(
        select(ApiKey)
        .join(Environment)
        .where(ApiKey.id == key_id, ApiKey.env_id == env_id, Environment.org_id == org_id)
    )
    api_key = result.scalar_one_or_none()
    if not api_key:
        raise HTTPException(status_code=404, detail="API key not found")

    api_key.revoked_at = datetime.now(timezone.utc)
    record_audit_log(
        db,
        org_id=org_id,
        actor_user_id=member.user_id,
        action="api_key.revoked",
        resource_type="api_key",
        resource_id=str(api_key.id),
    )
    await db.commit()


@router.post("/flags", response_model=FlagOut, status_code=status.HTTP_201_CREATED)
async def create_flag(
    org_id: uuid.UUID,
    payload: FlagCreateRequest,
    member: Annotated[Membership, Depends(require_org_role("admin", "editor"))],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    existing = await db.execute(
        select(Flag).where(Flag.org_id == org_id, Flag.key == payload.key)
    )
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=409, detail="Flag key already exists in this organization")

    flag = Flag(
        org_id=org_id,
        key=payload.key,
        name=payload.name,
        type=payload.type,
        description=payload.description,
    )
    db.add(flag)
    await db.flush()

    envs_res = await db.execute(select(Environment).where(Environment.org_id == org_id))
    envs = envs_res.scalars().all()
    for env in envs:
        db.add(FlagEnvConfig(flag_id=flag.id, env_id=env.id, enabled=False, rollout_percentage=0))

    record_audit_log(
        db,
        org_id=org_id,
        actor_user_id=member.user_id,
        action="flag.created",
        resource_type="flag",
        resource_id=str(flag.id),
        after_state={"key": flag.key, "name": flag.name, "type": flag.type},
    )
    await db.commit()

    for env in envs:
        await invalidate_env_flags_cache(env.id)

    res = await db.execute(
        select(Flag).options(selectinload(Flag.env_configs)).where(Flag.id == flag.id)
    )
    return res.scalar_one()


@router.get("/flags", response_model=list[FlagOut])
async def list_flags(
    org_id: uuid.UUID,
    _member: Annotated[Membership, Depends(require_org_role("admin", "editor", "viewer"))],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    result = await db.execute(
        select(Flag)
        .options(selectinload(Flag.env_configs))
        .where(Flag.org_id == org_id)
        .order_by(desc(Flag.created_at))
    )
    return result.scalars().all()


@router.patch("/flags/{flag_id}/environments/{env_id}", response_model=FlagEnvConfigOut)
async def update_flag_env_config(
    org_id: uuid.UUID,
    flag_id: uuid.UUID,
    env_id: uuid.UUID,
    payload: FlagEnvConfigUpdateRequest,
    member: Annotated[Membership, Depends(require_org_role("admin", "editor"))],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    result = await db.execute(
        select(FlagEnvConfig)
        .join(Flag)
        .where(
            FlagEnvConfig.flag_id == flag_id,
            FlagEnvConfig.env_id == env_id,
            Flag.org_id == org_id,
        )
    )
    cfg = result.scalar_one_or_none()
    if not cfg:
        raise HTTPException(status_code=404, detail="Flag environment config not found")

    before = {
        "enabled": cfg.enabled,
        "rollout_percentage": cfg.rollout_percentage,
        "variants_json": cfg.variants_json,
        "targeting_rules_json": cfg.targeting_rules_json,
    }

    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(cfg, field, value)

    after = {
        "enabled": cfg.enabled,
        "rollout_percentage": cfg.rollout_percentage,
        "variants_json": cfg.variants_json,
        "targeting_rules_json": cfg.targeting_rules_json,
    }

    record_audit_log(
        db,
        org_id=org_id,
        actor_user_id=member.user_id,
        action="flag.updated",
        resource_type="flag",
        resource_id=str(flag_id),
        before_state=before,
        after_state=after,
    )
    await db.commit()
    await db.refresh(cfg)

    await invalidate_env_flags_cache(env_id)
    return cfg


@router.get("/audit-logs", response_model=list[AuditLogOut])
async def list_audit_logs(
    org_id: uuid.UUID,
    _member: Annotated[Membership, Depends(require_org_role("admin", "editor", "viewer"))],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    result = await db.execute(
        select(AuditLog)
        .where(AuditLog.org_id == org_id)
        .order_by(desc(AuditLog.created_at))
        .limit(50)
    )
    return result.scalars().all()