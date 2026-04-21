"""API v1 router aggregation."""

from fastapi import APIRouter

from .notifications import router as notifications_router

router = APIRouter(prefix="/api/v1")
router.include_router(notifications_router)

__all__ = ["router"]
