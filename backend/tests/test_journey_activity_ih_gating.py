import asyncio
import unittest
from types import SimpleNamespace
from unittest.mock import patch
from uuid import uuid4

from app.api.v1 import journey as journey_api
from app.models.journey import JourneyUpdateDraftRequiredRequest


class JourneyActivityIHGatingTests(unittest.TestCase):
    def test_sets_draft_definition_status_when_description_missing(self):
        flow = {
            "steps": [
                {
                    "id": "step-1",
                    "title": "Create infra",
                    "description": "",
                }
            ]
        }

        normalized = journey_api._normalize_activity_definition_status(flow)
        step = normalized["steps"][0]

        self.assertEqual(step.get("definitionStatus"), "draft")
        self.assertEqual(step.get("definition_status"), "draft")

    def test_sets_defined_definition_status_when_description_present(self):
        flow = {
            "steps": [
                {
                    "id": "step-1",
                    "title": "Create infra",
                    "description": "Provision baseline cloud infrastructure",
                }
            ]
        }

        normalized = journey_api._normalize_activity_definition_status(flow)
        step = normalized["steps"][0]

        self.assertEqual(step.get("definitionStatus"), "defined")
        self.assertEqual(step.get("definition_status"), "defined")

    def test_detects_incomplete_new_or_changed_activity(self):
        current_flow = {
            "steps": [
                {
                    "id": "step-1",
                    "title": "Existing activity",
                    "description": "Already complete",
                }
            ]
        }

        incoming_flow = {
            "steps": [
                {
                    "id": "step-1",
                    "title": "Existing activity",
                    "description": "Already complete",
                },
                {
                    "id": "step-2",
                    "title": "New activity",
                    "description": "",
                },
            ]
        }

        self.assertTrue(journey_api._has_incomplete_activity_changes(current_flow, incoming_flow))

    def test_ignores_existing_unchanged_incomplete_activity(self):
        current_flow = {
            "steps": [
                {
                    "id": "step-1",
                    "title": "Draft activity",
                    "description": "",
                }
            ]
        }
        incoming_flow = {
            "steps": [
                {
                    "id": "step-1",
                    "title": "Draft activity",
                    "description": "",
                },
                {
                    "id": "step-2",
                    "title": "Ready activity",
                    "description": "Complete definition",
                },
            ]
        }

        self.assertFalse(journey_api._has_incomplete_activity_changes(current_flow, incoming_flow))

    def test_api_skips_ih_stream_for_incomplete_activity_update(self):
        journey_id = uuid4()
        request = JourneyUpdateDraftRequiredRequest(
            flow_json={
                "steps": [
                    {
                        "id": "step-1",
                        "title": "Only name provided",
                        "description": "",
                    }
                ],
                "phases": [],
            },
            flow_metadata={},
        )
        credentials = SimpleNamespace(credentials="token")

        with patch.object(
            journey_api,
            "extract_tenant_user_and_info",
            return_value=("tenant-1", "user-1", "Test User"),
        ), patch.object(
            journey_api,
            "get_journey_draft_context_for_user",
            return_value=(str(uuid4()), str(uuid4()), {"steps": [], "phases": []}),
        ), patch.object(
            journey_api,
            "_emit_step_phase_audits",
        ), patch.object(
            journey_api,
            "emit_audit_event",
        ), patch.object(
            journey_api,
            "append_or_create_draft",
        ) as append_or_create_draft_mock, patch.object(
            journey_api,
            "stream_and_log_chat_completion",
        ) as stream_and_log_chat_completion_mock:
            response = asyncio.run(
                journey_api.api_update_journey_draft(
                    journey_id=journey_id,
                    request=request,
                    credentials=credentials,
                )
            )

        self.assertEqual(response.media_type, "text/event-stream")
        append_or_create_draft_mock.assert_called_once()
        stream_and_log_chat_completion_mock.assert_not_called()


if __name__ == "__main__":
    unittest.main()
