"""Health check endpoints."""

import logging
from datetime import UTC, datetime

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import text

from app.db.engine import engine
from app.models.health import HealthResponse

logger = logging.getLogger(__name__)

router = APIRouter()


def _check_database() -> bool:
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
        return True
    except Exception as exc:
        logger.error("Database health check failed: %s", exc)
        return False


@router.get("/", response_model=HealthResponse, tags=["Health"])
async def get_health() -> HealthResponse:
    """Basic application health check."""
    return HealthResponse(status="ok", checked_at=datetime.now(UTC))


@router.get("/db", tags=["Health"])
async def get_db_health() -> dict:
    """Check Postgres connectivity."""
    if _check_database():
        return {
            "status": "ok",
            "db": "connected",
            "checked_at": datetime.now(UTC),
        }
    raise HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail="Database unavailable",
    )


@router.get("/ready", tags=["Health"])
async def get_readiness() -> dict:
    """Readiness probe — critical dependencies must be up."""
    checks = {"database": _check_database()}
    if all(checks.values()):
        return {"status": "ready", "checks": checks}
    raise HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail="Service not ready",
    )
