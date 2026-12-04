import uuid
from typing import Any

from pydantic import BaseModel, Field


class EvaluateRequest(BaseModel):
    user_id: str = Field(min_length=1, max_length=255)
    attributes: dict[str, Any] = Field(default_factory=dict)
    flag_keys: list[str] | None = None


class FlagEvalResult(BaseModel):
    flag_key: str
    enabled: bool
    variant: Any
    reason: str
    bucket: int | None = None


class EvaluateResponse(BaseModel):
    environment_id: uuid.UUID
    cache_status: str
    latency_ms: float
    flags: dict[str, FlagEvalResult]