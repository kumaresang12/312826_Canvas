"""Tests for early access API endpoints."""

import pytest
from fastapi.testclient import TestClient
from unittest.mock import patch

from app.main import create_app


@pytest.fixture
def client():
    """Create a test client with a fresh app instance."""
    app = create_app()
    return TestClient(app)


class TestEarlyAccessRequest:
    """Test early access request endpoint behavior."""

    def test_early_access_request_succeeds_when_flag_disabled(self, client):
        """POST /v1/early-access/request returns 201 when flag is disabled (default)."""
        payload = {
            "email": "test@example.com",
            "business_and_regions": "US East Coast",
            "markets_and_industry_details": "Finance",
            "location": "New York",
        }
        response = client.post("/v1/early-access/request", json=payload)
        assert response.status_code == 201

    def test_early_access_request_blocked_when_flag_enabled(self, client):
        """POST /v1/early-access/request returns 404 when flag is enabled."""
        with patch("app.api.v1.early_access.settings.early_access_request_internal_only", True):
            payload = {
                "email": "test@example.com",
                "business_and_regions": "US East Coast",
                "markets_and_industry_details": "Finance",
                "location": "New York",
            }
            response = client.post("/v1/early-access/request", json=payload)
            assert response.status_code == 404
            assert response.json()["detail"] == "Not Found"

    def test_early_access_request_validation_still_applies_when_flag_disabled(self, client):
        """Input validation occurs before the flag check."""
        # Invalid email format
        payload = {
            "email": "invalid-email",
            "business_and_regions": "US East Coast",
            "markets_and_industry_details": "Finance",
            "location": "New York",
        }
        response = client.post("/v1/early-access/request", json=payload)
        assert response.status_code == 422  # Validation error, not 201

    def test_early_access_request_requires_all_fields(self, client):
        """POST /v1/early-access/request returns 422 when required fields are missing."""
        payload = {
            "email": "test@example.com",
            # Missing business_and_regions, markets_and_industry_details, location
        }
        response = client.post("/v1/early-access/request", json=payload)
        assert response.status_code == 422
