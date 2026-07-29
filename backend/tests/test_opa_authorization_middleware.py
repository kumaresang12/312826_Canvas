from __future__ import annotations

from types import SimpleNamespace

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.middleware.opa_authorization import OPAAuthorizationMiddleware, AuthorizationDecision


class _FakeSession:
    def __init__(self) -> None:
        self.user = SimpleNamespace(
            sub="user-1",
            email="user@example.com",
            roles=["canvas-member"],
        )

    def is_authenticated(self) -> bool:
        return True


def _create_app() -> FastAPI:
    app = FastAPI()
    app.add_middleware(OPAAuthorizationMiddleware)

    @app.get("/v1/projects")
    async def list_projects():
        return {"ok": True}

    @app.get("/v1/health/db")
    async def health_db():
        return {"status": "ok"}

    @app.get("/v1/worklist")
    async def worklist_index():
        return {"ok": True}

    return app


def test_opa_middleware_allows_request(monkeypatch) -> None:
    async def fake_load_session(_request):
        return _FakeSession()

    async def fake_request_decision(self, *, url: str, payload: dict, trace_id: str):
        assert url
        assert payload["data"]["api"]["uri"] == "/v1/projects"
        assert payload["data"]["api"]["verb"] == "GET"
        assert payload["data"]["trace_context"]["trace_id"] == trace_id
        return AuthorizationDecision(allow=True)

    monkeypatch.setattr("app.middleware.opa_authorization.load_session", fake_load_session)
    monkeypatch.setattr("app.middleware.opa_authorization._build_decision_url", lambda: "https://opa.example.com/v1/policies/decide")
    monkeypatch.setattr(OPAAuthorizationMiddleware, "_request_decision", fake_request_decision)

    client = TestClient(_create_app())
    response = client.get("/v1/projects", headers={"X-Canvas-Workspace-Id": "ws-1", "X-Canvas-Role-Id": "role-1"})

    assert response.status_code == 200
    assert response.json() == {"ok": True}
    assert response.headers.get("X-Trace-Id")


def test_opa_middleware_denies_request(monkeypatch) -> None:
    async def fake_load_session(_request):
        return _FakeSession()

    async def fake_request_decision(self, *, url: str, payload: dict, trace_id: str):
        return AuthorizationDecision(allow=False, reason="Permission denied")

    monkeypatch.setattr("app.middleware.opa_authorization.load_session", fake_load_session)
    monkeypatch.setattr("app.middleware.opa_authorization._build_decision_url", lambda: "https://opa.example.com/v1/policies/decide")
    monkeypatch.setattr(OPAAuthorizationMiddleware, "_request_decision", fake_request_decision)

    client = TestClient(_create_app())
    response = client.get("/v1/projects")

    assert response.status_code == 403
    assert response.json()["detail"] == "Permission denied"
    assert response.json()["trace_id"]


def test_opa_middleware_fails_closed_when_service_unavailable(monkeypatch) -> None:
    async def fake_load_session(_request):
        return _FakeSession()

    async def fake_request_decision(self, *, url: str, payload: dict, trace_id: str):
        return AuthorizationDecision(allow=False, reason="Authorization service unavailable")

    monkeypatch.setattr("app.middleware.opa_authorization.load_session", fake_load_session)
    monkeypatch.setattr("app.middleware.opa_authorization._build_decision_url", lambda: "https://opa.example.com/v1/policies/decide")
    monkeypatch.setattr(OPAAuthorizationMiddleware, "_request_decision", fake_request_decision)

    client = TestClient(_create_app())
    response = client.get("/v1/projects")

    assert response.status_code == 403
    assert response.json()["detail"] == "Authorization service unavailable"


def test_opa_middleware_skips_health_subpaths(monkeypatch) -> None:
    async def fake_load_session(_request):
        return _FakeSession()

    async def fake_request_decision(self, *, url: str, payload: dict, trace_id: str):
        raise AssertionError("OPA decision should not be called for health subpaths")

    monkeypatch.setattr("app.middleware.opa_authorization.load_session", fake_load_session)
    monkeypatch.setattr("app.middleware.opa_authorization._build_decision_url", lambda: "https://opa.example.com/v1/policies/decide")
    monkeypatch.setattr(OPAAuthorizationMiddleware, "_request_decision", fake_request_decision)

    client = TestClient(_create_app())
    response = client.get("/v1/health/db")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_opa_middleware_project_rbac_demo_bypasses_non_project_routes(monkeypatch) -> None:
    from app.core.config import settings

    async def fake_load_session(_request):
        return _FakeSession()

    async def fake_request_decision(self, *, url: str, payload: dict, trace_id: str):
        raise AssertionError("OPA decision should not be called for non-project routes in demo mode")

    monkeypatch.setattr(settings, "opa_project_rbac_demo_mode", True, raising=False)
    monkeypatch.setattr("app.middleware.opa_authorization.load_session", fake_load_session)
    monkeypatch.setattr("app.middleware.opa_authorization._build_decision_url", lambda: "https://opa.example.com/v1/policies/decide")
    monkeypatch.setattr(OPAAuthorizationMiddleware, "_request_decision", fake_request_decision)

    client = TestClient(_create_app())
    response = client.get("/v1/worklist")

    assert response.status_code == 200
    assert response.json() == {"ok": True}
