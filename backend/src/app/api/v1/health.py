"""Health check endpoints."""

import logging
from datetime import UTC, datetime

from fastapi import APIRouter, HTTPException, status

from app.db.postgres import db, db_init_error
from app.models.health import HealthResponse

logger = logging.getLogger(__name__)

router = APIRouter()


@router.get("/", response_model=HealthResponse, tags=["Health"])
async def get_health():
    """Get application health status.

    Returns:
        Basic health check response with timestamp
    """
    return HealthResponse(status="ok", checked_at=datetime.now(UTC))


@router.get("/db", tags=["Health"])
async def get_db_health():
    """Check database (Postgres) connectivity.

    Returns:
        Database connection status and details

    Raises:
        HTTPException: If database is unavailable
    """
    if db is not None:
        logger.info("Database health check passed")
        return {
            "status": "ok",
            "db": "connected",
            "checked_at": datetime.now(UTC),
        }
    error_msg = db_init_error or "Database not initialized"
    logger.error(f"Database health check failed: {error_msg}")
    raise HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail=f"Database unavailable: {error_msg}",
    )


@router.get("/ready", tags=["Health"])
async def get_readiness():
    """Kubernetes-style readiness probe.

    Returns:
        Readiness status (ready if all critical dependencies are up)

    Raises:
        HTTPException: If service is not ready
    """
    # Check critical dependencies
    checks = {
        "database": db is not None,
    }

    all_ready = all(checks.values())

    if all_ready:
        logger.info("Readiness check passed")
        return {"status": "ready", "checks": checks}
    logger.warning(f"Readiness check failed: {checks}")
    raise HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail="Service not ready",
    )
