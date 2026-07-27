import unittest
from unittest.mock import patch

from app.services.workspace_access_service import (
    PROJECT_EDITOR_ROLE_ID,
    PROJECT_OWNER_ROLE_ID,
    WorkspaceAccess,
    _pick_primary_role_id,
    allowed_actions_for_role_id,
    evaluate_workspace_permission,
    normalize_construct_actions,
    project_role_name_for_role_id,
)


class WorkspaceAccessServiceTests(unittest.TestCase):
    def test_pick_primary_role_id_prefers_known_cp_roles(self) -> None:
        payload = {
            "user_roles": [
                {"role_id": "unknown-role", "role_name": "Other"},
                {"role_id": PROJECT_EDITOR_ROLE_ID, "role_name": "Project Editor"},
            ]
        }

        self.assertEqual(_pick_primary_role_id(payload), PROJECT_EDITOR_ROLE_ID)

    def test_role_id_maps_to_project_role_name(self) -> None:
        self.assertEqual(project_role_name_for_role_id(PROJECT_OWNER_ROLE_ID), "owner")
        self.assertEqual(project_role_name_for_role_id(PROJECT_EDITOR_ROLE_ID), "editor")
        self.assertIsNone(project_role_name_for_role_id("missing"))

    def test_evaluate_workspace_permission_falls_back_to_local_matrix_when_opa_disabled(self) -> None:
        workspace_access = WorkspaceAccess(
            workspace_id="aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
            user_email="ajith.b.rajendran@accenture.com",
            role_id=PROJECT_EDITOR_ROLE_ID,
            role_name="editor",
            scopes=["project.metadata.edit", "project.c"],
            allowed_actions=normalize_construct_actions(["project.metadata.edit", "project.c"]),
            source="control-plane",
        )

        with patch("app.services.workspace_access_service.settings.opa_url", ""):
            allow = evaluate_workspace_permission(
                tenant_id="riai-sec",
                workspace_access=workspace_access,
                action="project.metadata.edit",
                api_uri="/v1/projects/123",
                api_verb="PUT",
                jwt_claims={"azp": "canvas-web-core", "aud": ["canvas-backend-core"]},
            )
            deny = evaluate_workspace_permission(
                tenant_id="riai-sec",
                workspace_access=workspace_access,
                action="project.archive",
                api_uri="/v1/projects/123",
                api_verb="DELETE",
                jwt_claims={"azp": "canvas-web-core", "aud": ["canvas-backend-core"]},
            )

        self.assertTrue(allow.allow)
        self.assertEqual(allow.source, "fallback")
        self.assertFalse(deny.allow)

    def test_normalize_construct_actions_supports_legacy_and_expanded_scope_keys(self) -> None:
        self.assertEqual(
            normalize_construct_actions(["project.V", "project.C", "project.VIEW_ALL"]),
            frozenset(
                {
                    "project.metadata.view",
                    "project.session.create",
                    "project.journey.create",
                    "project.journey.view_all",
                    "project.session.view_all",
                }
            ),
        )


if __name__ == "__main__":
    unittest.main()