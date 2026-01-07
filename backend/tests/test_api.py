"""Tests for Canvas API."""

import pytest
from httpx import AsyncClient, ASGITransport

from reinvention_ai_canvas_backend.main import app


@pytest.fixture
async def client() -> AsyncClient:
    """Create test client."""
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        yield ac


@pytest.mark.asyncio
async def test_health_check(client: AsyncClient) -> None:
    """Test health check endpoint."""
    response = await client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "healthy"


@pytest.mark.asyncio
async def test_create_canvas(client: AsyncClient) -> None:
    """Test creating a canvas."""
    response = await client.post(
        "/api/canvas",
        json={"name": "Test Canvas", "description": "A test canvas"},
    )
    assert response.status_code == 201
    data = response.json()
    assert data["name"] == "Test Canvas"
    assert "id" in data


@pytest.mark.asyncio
async def test_list_canvas(client: AsyncClient) -> None:
    """Test listing canvas documents."""
    response = await client.get("/api/canvas")
    assert response.status_code == 200
    data = response.json()
    assert "items" in data
    assert "total" in data


@pytest.mark.asyncio
async def test_get_current_user(client: AsyncClient) -> None:
    """Test getting current user."""
    response = await client.get("/api/users/me")
    assert response.status_code == 200
    data = response.json()
    assert "email" in data
    assert "name" in data

