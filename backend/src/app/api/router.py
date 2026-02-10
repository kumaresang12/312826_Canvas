from fastapi import APIRouter

from .v1 import chat, health, project

api_router = APIRouter(prefix="/v1")

api_router.include_router(health.router, prefix="/health", tags=["Health"])
api_router.include_router(chat.router, prefix="", tags=["Chat Session"])
api_router.include_router(project.router, prefix="/projects", tags=["Project"])
