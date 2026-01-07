"""
Canvas Backend - Main FastAPI Application
"""

from contextlib import asynccontextmanager
from typing import AsyncGenerator

import structlog
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from reinvention_ai_canvas_backend.api.router import api_router
from reinvention_ai_canvas_backend.api.websocket import websocket_router
from reinvention_ai_canvas_backend.config import settings

logger = structlog.get_logger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    """Application lifespan handler."""
    logger.info("Starting Canvas Backend", version=settings.VERSION)
    yield
    logger.info("Shutting down Canvas Backend")


app = FastAPI(
    title="Reinvention.AI Canvas Backend",
    description="Backend API for Canvas - AI-powered visual workflow designer",
    version=settings.VERSION,
    docs_url="/api/docs" if settings.DEBUG else None,
    redoc_url="/api/redoc" if settings.DEBUG else None,
    openapi_url="/api/openapi.json" if settings.DEBUG else None,
    lifespan=lifespan,
)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routers
app.include_router(api_router, prefix="/api")
app.include_router(websocket_router, prefix="/ws")


@app.get("/health")
async def health_check() -> dict:
    """Health check endpoint."""
    return {
        "status": "healthy",
        "version": settings.VERSION,
        "service": "canvas-backend",
    }


@app.get("/")
async def root() -> dict:
    """Root endpoint."""
    return {
        "service": "Reinvention.AI Canvas Backend",
        "version": settings.VERSION,
        "docs": "/api/docs" if settings.DEBUG else None,
    }

