import unittest
from uuid import uuid4

from app.api.exceptions import ForbiddenError
from app.services.project_authorization_service import (
    ProjectAccessContext,
    ProjectAuthorizationService,
)


class ProjectAuthorizationServiceTeamMemberValidationTest(unittest.TestCase):
    def test_editor_cannot_change_own_role(self):
        context = ProjectAccessContext(
            tenant_id="tenant-1",
            project_id=uuid4(),
            user_id="editor-user",
            role="editor",
        )

        previous_team_members = [
            {"id": "owner-user", "role": "Owner"},
            {"id": "editor-user", "role": "Editor"},
            {"id": "member-user", "role": "Member"},
        ]
        incoming_team_members = [
            {"id": "owner-user", "role": "Owner"},
            {"id": "editor-user", "role": "Member"},
            {"id": "member-user", "role": "Member"},
        ]

        with self.assertRaises(ForbiddenError):
            ProjectAuthorizationService.validate_team_member_payload(
                context=context,
                previous_team_members=previous_team_members,
                incoming_team_members=incoming_team_members,
            )

    def test_editor_cannot_remove_self(self):
        context = ProjectAccessContext(
            tenant_id="tenant-1",
            project_id=uuid4(),
            user_id="editor-user",
            role="editor",
        )

        previous_team_members = [
            {"id": "owner-user", "role": "Owner"},
            {"id": "editor-user", "role": "Editor"},
            {"id": "member-user", "role": "Member"},
        ]
        incoming_team_members = [
            {"id": "owner-user", "role": "Owner"},
            {"id": "member-user", "role": "Editor"},
        ]

        with self.assertRaises(ForbiddenError):
            ProjectAuthorizationService.validate_team_member_payload(
                context=context,
                previous_team_members=previous_team_members,
                incoming_team_members=incoming_team_members,
            )

    def test_editor_can_modify_other_members(self):
        context = ProjectAccessContext(
            tenant_id="tenant-1",
            project_id=uuid4(),
            user_id="editor-user",
            role="editor",
        )

        previous_team_members = [
            {"id": "owner-user", "role": "Owner"},
            {"id": "editor-user", "role": "Editor"},
            {"id": "member-user", "role": "Member"},
        ]
        incoming_team_members = [
            {"id": "owner-user", "role": "Owner"},
            {"id": "editor-user", "role": "Editor"},
            {"id": "member-user", "role": "Editor"},
        ]

        ProjectAuthorizationService.validate_team_member_payload(
            context=context,
            previous_team_members=previous_team_members,
            incoming_team_members=incoming_team_members,
        )


if __name__ == "__main__":
    unittest.main()
