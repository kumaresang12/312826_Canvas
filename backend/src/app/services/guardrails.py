from guardrails_sdk import GuardrailsClient
from app.core.config import settings

guardrails = GuardrailsClient(
    base_url=settings.guardrails_service_url,
    api_key=settings.guardrails_service_api_key,
    timeout=settings.guardrails_service_timeout,
)
