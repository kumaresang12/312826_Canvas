"""Test cases for step status transitions and automatic agent mapping.

Tests cover:
1. Active-to-Draft transition: When description is removed, status reverts to draft
2. Automatic agent mapping: New complete steps are marked for agent assignment
3. Draft state enforcement: Incomplete steps stay in draft and don't trigger IH
"""

import pytest
from unittest.mock import MagicMock, patch
import copy
import json

# Import the helper functions to test
import sys
from pathlib import Path

# Add the app directory to path for imports
sys.path.insert(0, str(Path(__file__).parent.parent / "src"))

from app.api.v1.journey import (
    _normalize_activity_definition_status,
    _auto_map_agent_to_new_steps,
    _has_downgraded_activity,
    _step_title,
    _step_description,
    _step_is_ready_for_ih,
)


class TestActiveToDraftTransition:
    """Test that steps revert from Active/Defined to Draft when description is removed."""

    def test_defined_status_with_both_title_and_description(self):
        """Verify step gets 'defined' status when both title and description present."""
        flow = {
            "phases": [
                {
                    "id": "phase-1",
                    "title": "Phase 1",
                    "subPhases": [
                        {
                            "id": "subphase-1",
                            "title": "SubPhase 1",
                            "steps": [
                                {
                                    "id": "step-1",
                                    "title": "Implementation",
                                    "description": "Implement the feature",
                                }
                            ],
                        }
                    ],
                }
            ]
        }

        result = _normalize_activity_definition_status(flow)
        step = result["phases"][0]["subPhases"][0]["steps"][0]

        assert step["definitionStatus"] == "defined"
        assert step["definition_status"] == "defined"

    def test_draft_status_with_empty_description(self):
        """Verify step gets 'draft' status when description is empty."""
        flow = {
            "phases": [
                {
                    "id": "phase-1",
                    "title": "Phase 1",
                    "subPhases": [
                        {
                            "id": "subphase-1",
                            "title": "SubPhase 1",
                            "steps": [
                                {
                                    "id": "step-1",
                                    "title": "Implementation",
                                    "description": "",
                                }
                            ],
                        }
                    ],
                }
            ]
        }

        result = _normalize_activity_definition_status(flow)
        step = result["phases"][0]["subPhases"][0]["steps"][0]

        assert step["definitionStatus"] == "draft"
        assert step["definition_status"] == "draft"

    def test_draft_status_with_missing_description(self):
        """Verify step gets 'draft' status when description field is missing."""
        flow = {
            "phases": [
                {
                    "id": "phase-1",
                    "title": "Phase 1",
                    "subPhases": [
                        {
                            "id": "subphase-1",
                            "title": "SubPhase 1",
                            "steps": [
                                {
                                    "id": "step-1",
                                    "title": "Implementation",
                                    # No description field
                                }
                            ],
                        }
                    ],
                }
            ]
        }

        result = _normalize_activity_definition_status(flow)
        step = result["phases"][0]["subPhases"][0]["steps"][0]

        assert step["definitionStatus"] == "draft"
        assert step["definition_status"] == "draft"

    def test_downgrade_detection_description_removed(self):
        """Verify downgrade is detected when description is removed from a defined step."""
        current_flow = {
            "phases": [
                {
                    "id": "phase-1",
                    "subPhases": [
                        {
                            "id": "subphase-1",
                            "steps": [
                                {
                                    "id": "step-1",
                                    "title": "Implementation",
                                    "description": "Implement the feature",
                                    "definitionStatus": "defined",
                                }
                            ],
                        }
                    ],
                }
            ]
        }

        incoming_flow = {
            "phases": [
                {
                    "id": "phase-1",
                    "subPhases": [
                        {
                            "id": "subphase-1",
                            "steps": [
                                {
                                    "id": "step-1",
                                    "title": "Implementation",
                                    "description": "",  # Description removed
                                }
                            ],
                        }
                    ],
                }
            ]
        }

        # Normalize first to set status
        incoming_flow = _normalize_activity_definition_status(incoming_flow)

        is_downgraded = _has_downgraded_activity(current_flow, incoming_flow)
        assert is_downgraded is True

        # Verify status was set to draft
        step = incoming_flow["phases"][0]["subPhases"][0]["steps"][0]
        assert step["definitionStatus"] == "draft"

    def test_no_downgrade_when_both_still_present(self):
        """Verify no downgrade when both title and description remain present."""
        current_flow = {
            "phases": [
                {
                    "id": "phase-1",
                    "subPhases": [
                        {
                            "id": "subphase-1",
                            "steps": [
                                {
                                    "id": "step-1",
                                    "title": "Implementation",
                                    "description": "Implement the feature",
                                    "definitionStatus": "defined",
                                }
                            ],
                        }
                    ],
                }
            ]
        }

        incoming_flow = {
            "phases": [
                {
                    "id": "phase-1",
                    "subPhases": [
                        {
                            "id": "subphase-1",
                            "steps": [
                                {
                                    "id": "step-1",
                                    "title": "Implementation",
                                    "description": "Updated description",  # Changed but still present
                                }
                            ],
                        }
                    ],
                }
            ]
        }

        incoming_flow = _normalize_activity_definition_status(incoming_flow)
        is_downgraded = _has_downgraded_activity(current_flow, incoming_flow)
        assert is_downgraded is False


class TestAutomaticAgentMapping:
    """Test that agents are automatically assigned to new complete steps."""

    def test_new_complete_step_marked_for_agent_assignment(self):
        """Verify new complete step is marked for agent assignment."""
        current_flow = {
            "phases": [
                {
                    "id": "phase-1",
                    "subPhases": [
                        {"id": "subphase-1", "steps": []}  # Empty, no steps
                    ],
                }
            ]
        }

        incoming_flow = {
            "phases": [
                {
                    "id": "phase-1",
                    "subPhases": [
                        {
                            "id": "subphase-1",
                            "steps": [
                                {
                                    "id": "step-new-1",
                                    "title": "New Implementation",
                                    "description": "Implement the new feature",
                                }
                            ],
                        }
                    ],
                }
            ]
        }

        result = _auto_map_agent_to_new_steps(current_flow, incoming_flow)
        step = result["phases"][0]["subPhases"][0]["steps"][0]

        # Verify marker is set for auto-agent assignment
        assert step.get("_auto_assign_agent") is True

    def test_incomplete_step_not_marked_for_agent_assignment(self):
        """Verify incomplete step (missing description) is NOT marked for agent assignment."""
        current_flow = {
            "phases": [
                {
                    "id": "phase-1",
                    "subPhases": [
                        {"id": "subphase-1", "steps": []}
                    ],
                }
            ]
        }

        incoming_flow = {
            "phases": [
                {
                    "id": "phase-1",
                    "subPhases": [
                        {
                            "id": "subphase-1",
                            "steps": [
                                {
                                    "id": "step-new-1",
                                    "title": "New Implementation",
                                    "description": "",  # Missing description
                                }
                            ],
                        }
                    ],
                }
            ]
        }

        result = _auto_map_agent_to_new_steps(current_flow, incoming_flow)
        step = result["phases"][0]["subPhases"][0]["steps"][0]

        # Verify marker is NOT set
        assert step.get("_auto_assign_agent") is not True

    def test_existing_step_not_marked_for_agent_assignment(self):
        """Verify existing step (not new) is NOT marked for agent assignment even if complete."""
        current_flow = {
            "phases": [
                {
                    "id": "phase-1",
                    "subPhases": [
                        {
                            "id": "subphase-1",
                            "steps": [
                                {
                                    "id": "step-1",
                                    "title": "Existing Implementation",
                                    "description": "Existing description",
                                }
                            ],
                        }
                    ],
                }
            ]
        }

        incoming_flow = {
            "phases": [
                {
                    "id": "phase-1",
                    "subPhases": [
                        {
                            "id": "subphase-1",
                            "steps": [
                                {
                                    "id": "step-1",
                                    "title": "Existing Implementation",
                                    "description": "Updated description",
                                }
                            ],
                        }
                    ],
                }
            ]
        }

        result = _auto_map_agent_to_new_steps(current_flow, incoming_flow)
        step = result["phases"][0]["subPhases"][0]["steps"][0]

        # Verify marker is NOT set (step already existed)
        assert step.get("_auto_assign_agent") is not True

    def test_multiple_steps_agent_assignment_markers(self):
        """Verify agent assignment markers are set correctly for multiple new complete steps."""
        current_flow = {
            "phases": [
                {
                    "id": "phase-1",
                    "subPhases": [
                        {
                            "id": "subphase-1",
                            "steps": [
                                {
                                    "id": "step-1",
                                    "title": "Existing",
                                    "description": "Existing desc",
                                }
                            ],
                        }
                    ],
                }
            ]
        }

        incoming_flow = {
            "phases": [
                {
                    "id": "phase-1",
                    "subPhases": [
                        {
                            "id": "subphase-1",
                            "steps": [
                                {
                                    "id": "step-1",
                                    "title": "Existing",
                                    "description": "Existing desc",
                                },
                                {
                                    "id": "step-new-1",
                                    "title": "New Feature A",
                                    "description": "Implement Feature A",
                                },
                                {
                                    "id": "step-new-2",
                                    "title": "New Feature B",
                                    "description": "",  # Incomplete
                                },
                                {
                                    "id": "step-new-3",
                                    "title": "New Feature C",
                                    "description": "Implement Feature C",
                                },
                            ],
                        }
                    ],
                }
            ]
        }

        result = _auto_map_agent_to_new_steps(current_flow, incoming_flow)
        steps = result["phases"][0]["subPhases"][0]["steps"]

        # Verify markers
        assert steps[0].get("_auto_assign_agent") is not True  # Existing step
        assert steps[1].get("_auto_assign_agent") is True  # New and complete
        assert steps[2].get("_auto_assign_agent") is not True  # New but incomplete
        assert steps[3].get("_auto_assign_agent") is True  # New and complete


class TestIntegratedScenarios:
    """Test combined scenarios with status and agent assignment."""

    def test_complete_flow_new_step_to_defined_with_agent_marker(self):
        """Test complete flow: new step → normalized to defined status → marked for agent."""
        current_flow = {"phases": []}

        incoming_flow = {
            "phases": [
                {
                    "id": "phase-1",
                    "title": "Planning",
                    "subPhases": [
                        {
                            "id": "subphase-1",
                            "title": "Requirements",
                            "steps": [
                                {
                                    "id": "step-1",
                                    "title": "Define Requirements",
                                    "description": "Gather and document requirements",
                                }
                            ],
                        }
                    ],
                }
            ]
        }

        # Step 1: Normalize status
        normalized = _normalize_activity_definition_status(incoming_flow)
        step = normalized["phases"][0]["subPhases"][0]["steps"][0]
        assert step["definitionStatus"] == "defined"

        # Step 2: Mark for agent assignment
        result = _auto_map_agent_to_new_steps(current_flow, normalized)
        step = result["phases"][0]["subPhases"][0]["steps"][0]
        assert step["_auto_assign_agent"] is True
        assert step["definitionStatus"] == "defined"

    def test_description_removal_downgrade_to_draft(self):
        """Test complete scenario: defined step → description removed → status downgraded to draft."""
        # Initial state: defined step
        current_flow = {
            "phases": [
                {
                    "id": "phase-1",
                    "subPhases": [
                        {
                            "id": "subphase-1",
                            "steps": [
                                {
                                    "id": "step-1",
                                    "title": "Implement",
                                    "description": "Full implementation details",
                                    "definitionStatus": "defined",
                                }
                            ],
                        }
                    ],
                }
            ]
        }

        # User removes description
        incoming_flow = {
            "phases": [
                {
                    "id": "phase-1",
                    "subPhases": [
                        {
                            "id": "subphase-1",
                            "steps": [
                                {
                                    "id": "step-1",
                                    "title": "Implement",
                                    "description": "",
                                }
                            ],
                        }
                    ],
                }
            ]
        }

        # Normalize should set status to draft
        normalized = _normalize_activity_definition_status(incoming_flow)
        step = normalized["phases"][0]["subPhases"][0]["steps"][0]
        assert step["definitionStatus"] == "draft"

        # Downgrade detection should trigger
        is_downgraded = _has_downgraded_activity(current_flow, normalized)
        assert is_downgraded is True


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
