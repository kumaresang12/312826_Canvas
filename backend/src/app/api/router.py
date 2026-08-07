from fastapi import APIRouter

from .v1 import agent, audit, chat, chat_summary, genwizard, github, health, ih_models, ih_webhook, integration_hub, project, project_context, journey, journey_version, visualization, artifacts, tools, marketplace, favorites, worklist, users, files, steps, help_support, hitl, servicenow, session_share

api_router = APIRouter(prefix="/v1")

api_router.include_router(health.router, prefix="/health", tags=["Health"])
api_router.include_router(chat.router, prefix="/chat-sessions", tags=["Chat Session"])
api_router.include_router(chat.ask_ai_router, prefix="", tags=["Ask AI"])
api_router.include_router(chat_summary.router, prefix="/chat-sessions", tags=["Chat Summary"])
api_router.include_router(session_share.router, prefix="", tags=["Session Sharing"])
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
api_router.include_router(journey_version.router, prefix="/journeys", tags=["Journey Versions"])
api_router.include_router(journey_version.chat_router, prefix="/chat-sessions", tags=["Journey Versions"])
api_router.include_router(journey.template_router, prefix="/template", tags=["Journey Template"])
api_router.include_router(visualization.router, prefix="", tags=["Visualization"])
api_router.include_router(artifacts.router, prefix="/artifact", tags=["Artifacts"])
api_router.include_router(tools.router, prefix="/tools", tags=["Tools"])
api_router.include_router(marketplace.router, prefix="/marketplace", tags=["Marketplace"])
api_router.include_router(worklist.router, prefix="/worklist", tags=["Worklist"])
api_router.include_router(steps.router, prefix="/steps", tags=["Steps"])
api_router.include_router(users.router, prefix="/users", tags=["Users"])
api_router.include_router(audit.router, prefix="/audit", tags=["Audit"])
api_router.include_router(integration_hub.router, prefix="/integration-hub", tags=["Integration Hub"])
api_router.include_router(files.router, prefix="/files", tags=["Files"])
api_router.include_router(agent.router, prefix="/agents", tags=["Agent"])
api_router.include_router(help_support.router, prefix="/help", tags=["Help & Support"])
api_router.include_router(github.router, tags=["GitHub Wrapper"])
api_router.include_router(hitl.router, prefix="/hitl", tags=["HITL"])
api_router.include_router(servicenow.router, prefix="/servicenow", tags=["ServiceNow Wrapper"])
api_router.include_router(genwizard.router, prefix="/genwizard", tags=["GenWizard"])
api_router.include_router(ih_webhook.router, prefix="/webhooks", tags=["Webhooks"])
