import unittest
import sys
import types
from unittest.mock import patch
from uuid import uuid4

from fastapi import FastAPI
from fastapi.testclient import TestClient
from fastapi import HTTPException, status

# Avoid loading full app config/database settings while unit-testing API behavior.
mock_security = types.ModuleType("app.core.security")
mock_security.extract_tenant_and_user = lambda _credentials: ("tenant-1", "user-1")
mock_security.require_any_role = lambda _credentials, _allowed_roles: ("tenant-1", "admin-user")
sys.modules["app.core.security"] = mock_security

mock_engine = types.ModuleType("app.db.engine")
mock_engine.engine = object()
sys.modules["app.db.engine"] = mock_engine

from app.api.v1 import rbac as rbac_api


class RbacApiTest(unittest.TestCase):
    def setUp(self):
        app = FastAPI()
        app.include_router(rbac_api.router, prefix="/v1/rbac")
        self.client = TestClient(app)
        self.headers = {"Authorization": "Bearer test-token"}

    def test_create_permission_requires_tenant_admin_role(self):
        with patch.object(
            rbac_api,
            "_require_tenant_admin",
            side_effect=HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Tenant Admin role is required.",
            ),
        ):
            response = self.client.post(
                "/v1/rbac/permissions",
                headers=self.headers,
                json={
                    "permission_key": "project.metadata.edit",
                    "display_name": "Edit Project Metadata",
                    "scope": "project",
                },
            )

        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.json()["detail"], "Tenant Admin role is required.")

    def test_evaluate_permission_returns_decision_payload(self):
        with patch.object(
            rbac_api,
            "_require_tenant_and_user",
            return_value=("tenant-1", "user-1"),
        ):
            with patch.object(
                rbac_api.RbacService,
                "evaluate_permission",
                return_value=(True, ["tenant-admin"], "allowed"),
            ):
                response = self.client.post(
                    "/v1/rbac/evaluate",
                    headers=self.headers,
                    json={
                        "permission_key": "project.metadata.edit",
                        "scope_type": "project",
                        "scope_id": str(uuid4()),
                    },
                )

        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertTrue(body["allowed"])
        self.assertEqual(body["tenant_id"], "tenant-1")
        self.assertEqual(body["user_id"], "user-1")
        self.assertEqual(body["permission_key"], "project.metadata.edit")
        self.assertEqual(body["matched_role_keys"], ["tenant-admin"])
        self.assertEqual(body["reason"], "allowed")


if __name__ == "__main__":
    unittest.main()
