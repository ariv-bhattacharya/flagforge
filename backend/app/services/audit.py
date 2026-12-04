import uuid
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.models import AuditLog


def record_audit_log(
    db: AsyncSession,
    *,
    org_id: uuid.UUID,
    actor_user_id: uuid.UUID | None,
    action: str,
    resource_type: str,
    resource_id: str,
    before_state: dict[str, Any] | None = None,
    after_state: dict[str, Any] | None = None,
) -> None:
    db.add(
        AuditLog(
            org_id=org_id,
            actor_user_id=actor_user_id,
            action=action,
            resource_type=resource_type,
            resource_id=resource_id,
            before_state_json=before_state,
            after_state_json=after_state,
        )
    )