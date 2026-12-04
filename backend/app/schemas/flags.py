import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field


class EnvironmentOut(BaseModel):
    id: uuid.UUID
    name: str
    key: str

    model_config = {"from_attributes": True}


class ApiKeyCreateRequest(BaseModel):
    name: str = Field(min_length=2, max_length=120)


class ApiKeyOut(BaseModel):
    id: uuid.UUID
    name: str
    key_prefix: str
    revoked_at: datetime | None
    created_at: datetime

    model_config = {"from_attributes": True}


class ApiKeyCreatedResponse(ApiKeyOut):
    raw_key: str  # Shown once on creation


class FlagCreateRequest(BaseModel):
    key: str = Field(min_length=2, max_length=120, pattern=r"^[a-z0-9_-]+$")
    name: str = Field(min_length=2, max_length=120)
    type: str = Field(default="boolean", pattern=r"^(boolean|multivariate)$")
    description: str | None = None


class FlagEnvConfigUpdateRequest(BaseModel):
    enabled: bool | None = None
    rollout_percentage: int | None = Field(default=None, ge=0, le=100)
    variants_json: list[dict[str, Any]] | None = None
    targeting_rules_json: list[dict[str, Any]] | None = None


class FlagEnvConfigOut(BaseModel):
    id: uuid.UUID
    env_id: uuid.UUID
    enabled: bool
    rollout_percentage: int
    variants_json: list[dict[str, Any]]
    targeting_rules_json: list[dict[str, Any]]
    updated_at: datetime

    model_config = {"from_attributes": True}


class FlagOut(BaseModel):
    id: uuid.UUID
    key: str
    name: str
    type: str
    description: str | None
    created_at: datetime
    env_configs: list[FlagEnvConfigOut] = []

    model_config = {"from_attributes": True}


class AuditLogOut(BaseModel):
    id: uuid.UUID
    actor_user_id: uuid.UUID | None
    action: str
    resource_type: str
    resource_id: str
    before_state_json: dict[str, Any] | None
    after_state_json: dict[str, Any] | None
    created_at: datetime

    model_config = {"from_attributes": True}