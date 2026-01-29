import uuid
from datetime import UTC, datetime, timedelta

from app.models.chat import IntegrationHubResponse


def mock_integration_hub_call(
    _tenant_id: str,
    _user_id: str,
    _context: str,
    _journey_id: str,
    _access_token: str,
) -> IntegrationHubResponse:
    """Mock function to simulate Integration Hub API call.

    This function simulates a POST request to:
    integrationHub/v1/afal/chat/sessions

    Args:
        _tenant_id: Tenant identifier (unused in mock)
        _user_id: User identifier (unused in mock)
        _context: Chat context (unused in mock)
        _journey_id: Journey identifier (unused in mock)
        _access_token: JWT access token for authentication (unused in mock)

    Returns:
        IntegrationHubResponse with generated session_id, status, and expiration

    Note:
        This is a mock implementation. Replace with actual HTTP request
        when Integration Hub endpoint is configured.
    """
    # Generate a mock session_id
    session_id = str(uuid.uuid4())

    # Mock response
    return IntegrationHubResponse(
        session_id=session_id,
        status="active",
        expires_at=datetime.now(UTC) + timedelta(hours=24),
    )
