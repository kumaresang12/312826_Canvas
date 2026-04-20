"""FastAPI application entrypoint."""

import asyncio
import logging
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .api.v1.router import router as v1_router
from .config import settings
from .services.kafka_consumer_worker import get_worker
from .ws.notifications import router as ws_router

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:  # noqa: ARG001
    """Manage application startup and shutdown events.

    Startup:
    - Start Kafka consumer worker
    - Set up resources

    Shutdown:
    - Stop Kafka consumer worker
    - Clean up resources
    
    Note: Database initialization is handled by entrypoint.sh before app startup.
    """
    # Startup
    logger.info("Starting Notification Service")

    try:
        # Start Kafka consumer worker
        worker = await get_worker()
        await worker.start()
        if worker.running:
            logger.info("Kafka consumer worker started")
        else:
            logger.warning("Kafka consumer worker is not running; service will continue without Kafka consumption")
    except Exception as exc:
        logger.error(
            "Kafka consumer startup failed, but service startup will continue: %s",
            exc,
            exc_info=True,
        )

    try:
        yield
    except asyncio.CancelledError:
        # Expected during shutdown - suppress verbose traceback
        logger.debug("Application shutdown initiated")
        raise
    finally:
        # Shutdown
        logger.info("Shutting down Notification Service")


def create_app() -> FastAPI:
    """Create and configure the FastAPI application."""
    app = FastAPI(
        title=settings.api_title,
        version=settings.api_version,
        debug=settings.debug,
        lifespan=lifespan,
        docs_url="/docs",
        openapi_url="/openapi.json",
        redoc_url="/redoc",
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

    @app.get("/")
    async def root() -> dict:
        """Root endpoint."""
        return {
            "service": "notification-service",
            "version": settings.api_version,
            "docs": "/docs",
        }

    return app


app = create_app()


# Graceful shutdown handler for Kafka worker (fallback)
@app.on_event("shutdown")
async def shutdown_event() -> None:
    """Stop the Kafka consumer worker on shutdown."""
    try:
        from .services.kafka_consumer_worker import worker as global_worker

        if global_worker:
            await global_worker.stop()
            logger.info("Kafka consumer worker stopped")
    except Exception as exc:
        logger.error("Error during shutdown: %s", exc, exc_info=True)
