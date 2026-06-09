import unittest
from unittest.mock import patch
from uuid import uuid4

from app.api.v1 import journey as journey_api


class JourneyStepAuditDiffTests(unittest.TestCase):
    def test_ignores_new_only_step_fields(self):
        journey_id = uuid4()
        step_id = str(uuid4())
        phase_id = str(uuid4())

        current_flow = {
            "steps": [
                {
                    "id": step_id,
                    "title": "Current Step",
                    "phaseId": phase_id,
                }
            ],
            "phases": [],
        }
        incoming_flow = {
            "steps": [
                {
                    "id": step_id,
                    "title": "Current Step",
                    "phaseId": phase_id,
                    "agentName": "New Agent",
                }
            ],
            "phases": [],
        }

        with patch.object(journey_api, "emit_audit_event") as emit_audit_event_mock, patch.object(
            journey_api.event_helper, "fire_journey_step_updated"
        ):
            journey_api._emit_step_phase_audits(
                tenant_id="tenant-1",
                user_id="user-1",
                actor_name="User One",
                project_id=str(uuid4()),
                journey_id=journey_id,
                current_flow=current_flow,
                incoming_flow=incoming_flow,
            )

        emit_audit_event_mock.assert_not_called()

    def test_emits_only_changed_step_fields(self):
        journey_id = uuid4()
        step_id = str(uuid4())
        phase_id = str(uuid4())

        current_flow = {
            "steps": [
                {
                    "id": step_id,
                    "title": "Current Step",
                    "phaseId": phase_id,
                }
            ],
            "phases": [],
        }
        incoming_flow = {
            "steps": [
                {
                    "id": step_id,
                    "title": "Updated Step",
                    "phaseId": phase_id,
                }
            ],
            "phases": [],
        }

        with patch.object(journey_api, "emit_audit_event") as emit_audit_event_mock, patch.object(
            journey_api.event_helper, "fire_journey_step_updated"
        ):
            journey_api._emit_step_phase_audits(
                tenant_id="tenant-1",
                user_id="user-1",
                actor_name="User One",
                project_id=str(uuid4()),
                journey_id=journey_id,
                current_flow=current_flow,
                incoming_flow=incoming_flow,
            )

        self.assertEqual(emit_audit_event_mock.call_count, 1)
        kwargs = emit_audit_event_mock.call_args.kwargs
        self.assertEqual(kwargs["event_type"], "journey_step.updated")
        self.assertEqual(kwargs["event_data"]["fields_audited"]["changed_fields"], ["title"])


if __name__ == "__main__":
    unittest.main()
