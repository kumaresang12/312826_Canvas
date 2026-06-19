import unittest

from app.helpers.journey_helpers import reconcile_put_draft_update_flow


class JourneyReconcileStepDescriptionTests(unittest.TestCase):
    def test_requested_description_wins_over_stale_legacy_aliases(self):
        step_id = "b54d1de3-fea2-4c0e-9469-acbf130b2c60"
        edited_description = "Updated description from overview tab"

        existing_flow = {
            "steps": [
                {
                    "id": step_id,
                    "title": "Define Migration Scope & Requirements",
                    "description": "Old description",
                    "stepDescription": "Old description",
                    "step_description": "Old description",
                    "order": 1,
                    "stepIndex": 1,
                }
            ],
            "phases": [],
        }

        requested_flow = {
            "steps": [
                {
                    "id": step_id,
                    "title": "Define Migration Scope & Requirements",
                    # Frontend sends edited value here
                    "description": edited_description,
                    # Legacy aliases can still carry stale values in payload
                    "stepDescription": "Old description",
                    "step_description": "Old description",
                    "order": 1,
                    "stepIndex": 1,
                    "phase": {"phaseName": "Discover & Envision"},
                    "phaseTitle": "Discover & Envision",
                }
            ],
            "phases": [],
        }

        generated_flow = {
            "steps": [
                {
                    "id": step_id,
                    "title": "Define Migration Scope & Requirements",
                    "description": "IH generated description should not override",
                    "order": 1,
                    "stepIndex": 1,
                }
            ],
            "phases": [],
        }

        reconciled = reconcile_put_draft_update_flow(
            existing_flow=existing_flow,
            requested_flow=requested_flow,
            generated_flow=generated_flow,
        )

        step = reconciled["steps"][0]
        self.assertEqual(step.get("description"), edited_description)
        self.assertEqual(step.get("stepDescription"), edited_description)
        self.assertEqual(step.get("step_description"), edited_description)

    def test_requested_empty_description_is_preserved(self):
        step_id = "b54d1de3-fea2-4c0e-9469-acbf130b2c60"

        existing_flow = {
            "steps": [
                {
                    "id": step_id,
                    "title": "Define Migration Scope & Requirements",
                    "description": "Old description",
                    "stepDescription": "Old description",
                    "step_description": "Old description",
                    "order": 1,
                    "stepIndex": 1,
                }
            ],
            "phases": [],
        }

        requested_flow = {
            "steps": [
                {
                    "id": step_id,
                    "title": "Define Migration Scope & Requirements",
                    # Explicit clear action from user should be authoritative.
                    "description": "",
                    # Legacy alias can be stale and must not come back.
                    "stepDescription": "Old description",
                    "step_description": "Old description",
                    "order": 1,
                    "stepIndex": 1,
                    "phase": {"phaseName": "Discover & Envision"},
                    "phaseTitle": "Discover & Envision",
                }
            ],
            "phases": [],
        }

        generated_flow = {
            "steps": [
                {
                    "id": step_id,
                    "title": "Define Migration Scope & Requirements",
                    "description": "IH generated description should not override",
                    "order": 1,
                    "stepIndex": 1,
                }
            ],
            "phases": [],
        }

        reconciled = reconcile_put_draft_update_flow(
            existing_flow=existing_flow,
            requested_flow=requested_flow,
            generated_flow=generated_flow,
        )

        step = reconciled["steps"][0]
        self.assertEqual(step.get("description"), "")
        self.assertEqual(step.get("stepDescription"), "")
        self.assertEqual(step.get("step_description"), "")


if __name__ == "__main__":
    unittest.main()
