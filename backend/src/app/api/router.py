from fastapi import APIRouter

from .v1 import chat, health, project, journey, visualization, artifacts, tools, marketplace

api_router = APIRouter(prefix="/v1")

api_router.include_router(health.router, prefix="/health", tags=["Health"])
api_router.include_router(chat.router, prefix="/chat-sessions", tags=["Chat Session"])
api_router.include_router(project.router, prefix="/projects", tags=["Project"])
api_router.include_router(journey.router, prefix="/journeys", tags=["Journey"])
api_router.include_router(visualization.router, prefix="", tags=["Visualization"])
api_router.include_router(artifacts.router, prefix="/artifact", tags=["Artifacts"])
api_router.include_router(tools.router, prefix="/tools", tags=["Tools"])
api_router.include_router(marketplace.router, prefix="/marketplace", tags=["Marketplace"])