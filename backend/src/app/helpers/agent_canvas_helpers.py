from sqlmodel import Session

from app.db.engine import engine
from app.helpers.conversation_helpers import ensure_tenant_and_user


def ensure_tenant_and_user_in_canvas(tenant_id: str, user_id: str) -> None:
    """Write tenant/user rows to canvas_db.

    Agent services open a separate session against audit_engine (agent_registry).
    Since one session cannot span two databases, this helper handles the canvas_db
    side so agent services can open a clean audit_engine session separately.
    """
    with Session(engine) as session:
        ensure_tenant_and_user(session, tenant_id=tenant_id, user_id=user_id)
        session.commit()
