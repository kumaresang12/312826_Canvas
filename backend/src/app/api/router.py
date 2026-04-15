from fastapi import APIRouter

<<<<<<< HEAD
from .v1 import audit, chat, chat_summary, health, ih_models, project, project_context, journey, visualization, artifacts, tools, marketplace, favorites, worklist, users, early_access, auth_session
=======
from .v1 import audit, chat, chat_summary, health, integration_hub, ih_models, project, project_context, journey, visualization, artifacts, tools, marketplace, favorites, worklist, users, early_access
>>>>>>> 22aaab9e350a5c5d62a8666f5e8fb484860f9650

api_router = APIRouter(prefix="/v1")

api_router.include_router(health.router, prefix="/health", tags=["Health"])
api_router.include_router(chat.router, prefix="/chat-sessions", tags=["Chat Session"])
api_router.include_router(chat_summary.router, prefix="/chat-sessions", tags=["Chat Summary"])
api_router.include_router(favorites.router, prefix="/projects", tags=["Project Favorites"])
api_router.include_router(project.router, prefix="/projects", tags=["Project"])
api_router.include_router(project_context.router, prefix="/projects", tags=["Project Context"])
api_router.include_router(ih_models.router, prefix="", tags=["Models"])
api_router.include_router(
	favorites.router,
	prefix="",
	tags=["Favorites"],
	include_in_schema=False,
)
api_router.include_router(journey.router, prefix="/journeys", tags=["Journey"])
api_router.include_router(visualization.router, prefix="", tags=["Visualization"])
api_router.include_router(artifacts.router, prefix="/artifact", tags=["Artifacts"])
api_router.include_router(tools.router, prefix="/tools", tags=["Tools"])
api_router.include_router(marketplace.router, prefix="/marketplace", tags=["Marketplace"])
api_router.include_router(worklist.router, prefix="/worklist", tags=["Worklist"])
api_router.include_router(users.router, prefix="/users", tags=["Users"])
api_router.include_router(audit.router, prefix="/audit", tags=["Audit"])
api_router.include_router(early_access.router, prefix="/early-access", tags=["Early Access"])
api_router.include_router(auth_session.router, prefix="/auth", tags=["Auth Session"])
api_router.include_router(integration_hub.router, prefix="/integration-hub", tags=["Integration Hub"])

