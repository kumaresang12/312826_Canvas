"""FastAPI application entrypoint."""

import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .api.v1.router import router as v1_router
from .config import settings
from .services.kafka_consumer_worker import get_worker
from .ws.notifications import router as ws_router

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Create FastAPI app
app = FastAPI(
    title=settings.api_title,
    version=settings.api_version,
    debug=settings.debug,
)

# Add CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routers
app.include_router(v1_router)
app.include_router(ws_router)


@app.get("/health")
async def health_check() -> dict:
    """Health check endpoint."""
    return {"status": "healthy"}


@app.on_event("startup")
async def startup_event() -> None:
    """Initialize the Kafka consumer worker on startup."""
    try:
        worker = await get_worker()
        await worker.start()
        logger.info("Kafka consumer worker started")
    except Exception as exc:
        logger.error("Failed to start Kafka consumer worker: %s", exc)


@app.on_event("shutdown")
async def shutdown_event() -> None:
    """Stop the Kafka consumer worker on shutdown."""
    try:
        from .services.kafka_consumer_worker import worker as global_worker

        if global_worker:
            await global_worker.stop()
            logger.info("Kafka consumer worker stopped")
    except Exception as exc:
        logger.error("Failed to stop Kafka consumer worker: %s", exc)


@app.get("/")
async def root() -> dict:
    """Root endpoint."""
    return {
        "service": "notification-service",
        "version": settings.api_version,
        "docs": "/docs",
    }
