from __future__ import annotations

from types import SimpleNamespace

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.v1 import workspace_access


def _create_test_client() -> TestClient:
    app = FastAPI()
    app.include_router(workspace_access.router, prefix="/v1")
    return TestClient(app)


class _FakeSession:
    def __init__(self, access_token: str = "canvas-token") -> None:
        self.access_token = access_token

    def is_authenticated(self) -> bool:
        return True


class _FakeResponse:
    def __init__(self, payload: dict, status_code: int = 200) -> None:
        self._payload = payload
        self.status_code = status_code
        self.is_error = status_code >= 400
        self.text = ""

    def json(self) -> dict:
        return self._payload


def test_bff_workspaces_my_proxies_with_exchanged_control_plane_token(monkeypatch) -> None:
    captured: dict[str, object] = {}

    async def fake_load_session(_request):
        return _FakeSession()

    async def fake_exchange(_access_token: str, audience: str):
        captured["audience"] = audience
        return "cp-token"

    class _FakeAsyncClient:
        def __init__(self, *args, **kwargs) -> None:
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, exc_type, exc, tb) -> bool:
            return False

        async def get(self, url: str, headers: dict[str, str]):
            captured["url"] = url
            captured["headers"] = headers
            return _FakeResponse(
                {
                    "workspaces": [
                        {
                            "id": "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
                            "name": "Master Tenant",
                            "workspace_type": "tenant",
                        }
                    ]
                }
            )

    monkeypatch.setattr(workspace_access, "load_session", fake_load_session)
    monkeypatch.setattr(workspace_access, "exchange_token_for_access", fake_exchange)
    monkeypatch.setattr(workspace_access.settings, "control_plane_api_url", "https://cp.example.com/riai/cp-superadmin-backend")
    monkeypatch.setattr(workspace_access.settings, "control_plane_audience", "control-plane-backend-core")
    monkeypatch.setattr(workspace_access.httpx, "AsyncClient", _FakeAsyncClient)

    client = _create_test_client()
    response = client.get("/v1/workspaces/my")

    assert response.status_code == 200
    assert response.json()["workspaces"][0]["id"] == "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee"
    assert captured["audience"] == "control-plane-backend-core"
    assert captured["url"] == "https://cp.example.com/riai/cp-superadmin-backend/v1/workspaces/my"
    assert captured["headers"] == {
        "Accept": "application/json",
        "Authorization": "Bearer cp-token",
    }


def test_bff_workspace_my_access_proxies_current_workspace_lookup(monkeypatch) -> None:
    captured: dict[str, object] = {}

    async def fake_load_session(_request):
        return _FakeSession()

    async def fake_exchange(_access_token: str, audience: str):
        captured["audience"] = audience
        return "cp-token"

    class _FakeAsyncClient:
        def __init__(self, *args, **kwargs) -> None:
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, exc_type, exc, tb) -> bool:
            return False

        async def get(self, url: str, headers: dict[str, str]):
            captured["url"] = url
            captured["headers"] = headers
            return _FakeResponse(
                {
                    "user_roles": [
                        {
                            "role_id": "c2000000-0000-4000-8000-000000000001",
                            "role_name": "Project Owner",
                        }
                    ],
                    "scopes": {
                        "construct": [
                            "project.metadata.view",
                            "project.metadata.edit",
                        ]
                    },
                }
            )

    monkeypatch.setattr(workspace_access, "load_session", fake_load_session)
    monkeypatch.setattr(workspace_access, "exchange_token_for_access", fake_exchange)
    monkeypatch.setattr(workspace_access.settings, "control_plane_api_url", "https://cp.example.com/riai/cp-superadmin-backend")
    monkeypatch.setattr(workspace_access.settings, "control_plane_audience", "control-plane-backend-core")
    monkeypatch.setattr(workspace_access.httpx, "AsyncClient", _FakeAsyncClient)

    client = _create_test_client()
    response = client.get(
        "/v1/workspaces/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee/my-access/Ajith.B.Rajendran@accenture.com"
    )

    assert response.status_code == 200
    assert response.json()["user_roles"][0]["role_name"] == "Project Owner"
    assert captured["audience"] == "control-plane-backend-core"
    assert (
        captured["url"]
        == "https://cp.example.com/riai/cp-superadmin-backend/v1/workspaces/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee/my-access/ajith.b.rajendran@accenture.com"
    )