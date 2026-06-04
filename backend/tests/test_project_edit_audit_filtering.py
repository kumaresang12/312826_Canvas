import unittest
from unittest.mock import patch
from uuid import uuid4

from app.api.v1 import project as project_api


class ProjectEditAuditFilteringTests(unittest.TestCase):
    def test_emits_only_for_provided_fields_on_update(self):
        project_id = uuid4()

        previous_fields = {
            "project_name": "Existing Name",
            "project_type": "Research",
            "project_description": "Existing Description",
            "client": "Client A",
            "industry": ["Banking"],
            "project_start_date": None,
            "project_end_date": None,
        }
        current_fields = {
            "project_name": None,
            "project_type": "ITSM",
            "project_description": None,
            "client": None,
            "industry": None,
            "project_start_date": None,
            "project_end_date": None,
        }

        with patch.object(project_api, "emit_audit_event") as emit_audit_event_mock:
            project_api._emit_project_field_level_audits(
                tenant_id="tenant-1",
                user_id="user-1",
                project_id=project_id,
                previous_fields=previous_fields,
                provided_fields={"project_type"},
                current_fields=current_fields,
            )

        self.assertEqual(emit_audit_event_mock.call_count, 1)
        event_data = emit_audit_event_mock.call_args.kwargs["event_data"]
        self.assertEqual(event_data["field"], "project_type")
        self.assertEqual(event_data["new_value"], "ITSM")

    def test_does_not_emit_when_provided_field_is_unchanged(self):
        project_id = uuid4()

        with patch.object(project_api, "emit_audit_event") as emit_audit_event_mock:
            project_api._emit_project_field_level_audits(
                tenant_id="tenant-1",
                user_id="user-1",
                project_id=project_id,
                previous_fields={"project_type": "ITSM"},
                provided_fields={"project_type"},
                current_fields={"project_type": "ITSM"},
            )

        emit_audit_event_mock.assert_not_called()


if __name__ == "__main__":
    unittest.main()
