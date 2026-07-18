"""FastAPI application factory and setup."""

import asyncio
import logging
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
import os
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from app.api.auth_bff import router as auth_bff_router
from app.api.router import api_router
from app.core.config import settings
from app.core.logging import init_logging
from app.core.network_security import enforce_internal_request
from app.db.init_db import init_db
from app.middleware.auth_api_key import APIKeyMiddleware
from app.services.bff_auth import BFFSessionRefreshMiddleware

init_logging()  # Reads log level from settings
logger = logging.getLogger(__name__)


def _parse_valid_api_keys(raw_keys: str) -> set[str]:
    """Parse comma-separated VALID_API_KEYS into a normalized set."""
    return {key.strip() for key in raw_keys.split(",") if key.strip()}


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:  # noqa: ARG001
    """Manage application startup and shutdown events.

    Startup:
    - Log application startup
    - Validate DB connections
    - Initialize Database Tables
    - Set up resources

    Shutdown:
    - Close DB connections
    - Clean up resources
    """
    # Startup
    logger.info(f"Starting {settings.app_name} in {settings.environment} mode")
    
    # try:
    #     # Incremental schema changes are handled by Alembic migrations
    #     await asyncio.to_thread(init_db)
    # except Exception as e:
    #     logger.error(f"Startup DB initialization failed: {e}")
    #     raise e

    try:
        yield
    except asyncio.CancelledError:
        # Expected during shutdown - suppress verbose traceback
        logger.debug("Application shutdown initiated")
        raise
    finally:
        # Shutdown
        logger.info(f"Shutting down {settings.app_name}")


def create_app() -> FastAPI:
    """Create and configure the FastAPI application.

    Returns:
        Configured FastAPI application instance
    """
    app = FastAPI(
        title=settings.app_name,
        version=settings.version,
        description="Backend BFF (Backend for Frontend) API",
        debug=settings.debug,
        lifespan=lifespan,
        docs_url="/docs",
        openapi_url="/openapi.json",
        redoc_url="/redoc",
        root_path= os.getenv("ROOT_PATH", "/riai/canvas-backend"),
    )

    auth_api_keys = _parse_valid_api_keys(settings.valid_api_keys)
    if auth_api_keys:
        logger.info(
            "Docs API key protection enabled with %d configured keys",
            len(auth_api_keys),
        )
    else:
        logger.warning(
            "VALID_API_KEYS is empty; docs endpoints will reject all requests"
        )

    app.add_middleware(APIKeyMiddleware, valid_keys=auth_api_keys)
    app.add_middleware(BFFSessionRefreshMiddleware)

    @app.middleware("http")
    async def add_security_headers(request: Request, call_next):
        response = await call_next(request)
        response.headers.setdefault("Content-Security-Policy", "default-src 'self'")
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        return response

    @app.get("/", tags=["Health"])
    async def root(request: Request):
        """Root endpoint for server status."""
        enforce_internal_request(request, "root_status")
        return {"message": "Server successfully running"}

    @app.get("/health", tags=["Health"])
    async def health_check(request: Request):
        """Health check endpoint for readiness/liveness probes."""
        enforce_internal_request(request, "root_health")
        return {"status": "ok"}

    # Configure CORS based on environment
    # Development: Allow local dev server origins with credentials
    # Production: Restrict to configured origins with credentials
    allowed_origins = [
        "http://localhost:3000",
        "https://localhost:3000",
        "http://localhost:5173",
        "https://localhost:5173",
    ]
    allow_credentials = True  # Required for BFF auth with HttpOnly cookies
    if settings.debug:
        logger.info("CORS: Development mode - allowing specific origins with credentials for BFF")
    else:
        logger.info(f"CORS: Production mode - allowed origins: {allowed_origins}")

    app.add_middleware(
        CORSMiddleware,
        allow_origins=allowed_origins,
        allow_credentials=allow_credentials,
        allow_methods=["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
        allow_headers=["*"],
        max_age=3600,  # Cache preflight requests for 1 hour
    )

    # Include all API routes
    app.include_router(auth_bff_router)
    app.include_router(api_router)

    # Expose backend assets so markdown content can reference shared icon files.
    assets_dir = Path(__file__).resolve().parents[2] / "assets"
    if assets_dir.exists() and assets_dir.is_dir():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")
    else:
        logger.warning("Assets directory not found; markdown icon URLs may not resolve: %s", assets_dir)

    # Dev-only HTML tools (e.g. agent-build-tester) — same-origin, no React app needed.
    if settings.debug:
        dev_dir = Path(__file__).resolve().parents[2] / "dev"
        if dev_dir.exists() and dev_dir.is_dir():
            app.mount("/dev", StaticFiles(directory=str(dev_dir), html=True), name="dev")
            logger.info("Dev tools mounted at /dev from %s", dev_dir)

    # Add exception handlers
    @app.exception_handler(ValueError)
    async def value_error_handler(_: Request, exc: ValueError):
        logger.error(f"ValueError: {exc}")
        return JSONResponse(
            status_code=400,
            content={
                "error": "ValidationError",
                "status_code": 400,
                "detail": str(exc),
            },
        )

    @app.exception_handler(Exception)
    async def general_exception_handler(_: Request, exc: Exception):
        logger.error(f"Unexpected error: {exc}", exc_info=True)
        status_code = 500
        detail = "Internal server error"

        if settings.debug:
            detail = str(exc)

        return JSONResponse(
            status_code=status_code,
            content={
                "error": "InternalServerError",
                "status_code": status_code,
                "detail": detail,
            },
        )

    return app


app = create_app()


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "app.main:app",
        host=settings.server_host,
        port=settings.server_port,
        reload=settings.debug,
        log_level=settings.log_level.lower(),
    )
