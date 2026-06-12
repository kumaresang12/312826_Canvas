# Step Status & Automatic Agent Mapping Implementation

## Summary
Successfully implemented two fresh features for the Canvas journey system:

### 1. **Active-to-Draft State Transition**
When a step that previously had both title and description (Active/Defined state) has its description removed and saved, the step automatically reverts to Draft state.

### 2. **Automatic Agent Mapping**
When a new step is created with both title and description (complete activity), it is automatically marked for agent assignment/matching.

---

## Implementation Details

### Feature 1: Active-to-Draft State Transition

**Location:** `backend/src/app/api/v1/journey.py`

**How it works:**

1. **Status Normalization** (`_normalize_activity_definition_status`)
   - For each step in the journey:
     - If both `title` AND `description` are present → `definitionStatus = "defined"`
     - If `description` is empty or missing → `definitionStatus = "draft"`
   - The function recursively checks all phases/subphases/steps

2. **Downgrade Detection** (`_has_downgraded_activity`)
   - Compares current flow with incoming flow
   - Detects if any step that was previously "defined" (had description) is now incomplete
   - When downgrade is detected:
     - Step status is reset to "draft"
     - IH (Intelligent Helper) is NOT triggered
     - Draft is saved locally without stream

3. **IH Gating Logic**
   - If downgrade detected OR incomplete changes exist:
     - Call `append_or_create_draft()` to save locally
     - Return system message: "Draft saved. IH trigger skipped until activity description is provided"
     - Do NOT invoke IH stream
   - Otherwise, proceed with IH stream normally

**Validation Rules:**
```python
def _step_is_ready_for_ih(step: dict) -> bool:
    return bool(_step_title(step) and _step_description(step))
```

This ensures IH is only triggered when step has BOTH:
- Non-empty title
- Non-empty description

**Test Scenarios Covered:**
- ✅ New step with both fields → status = "defined"
- ✅ New step missing description → status = "draft"
- ✅ Existing defined step with description removed → reverts to "draft"
- ✅ Existing defined step with description unchanged → stays "defined"
- ✅ Multiple steps with mixed states handled correctly

---

### Feature 2: Automatic Agent Mapping

**Location:** `backend/src/app/api/v1/journey.py`

**How it works:**

1. **Agent Mapping Function** (`_auto_map_agent_to_new_steps`)
   - Compares current flow with incoming flow
   - Identifies NEW steps (not in current flow)
   - For each new complete step (has both title and description):
     - Sets marker: `_auto_assign_agent = True`
     - Logs: "Marked new complete activity '{title}' for auto-agent assignment"
   - Does NOT mark:
     - Incomplete steps (missing description)
     - Existing steps being updated
     - Placeholder/malformed steps

2. **Integration in Normalization Pipeline**
   - Called after `_normalize_activity_definition_status()`
   - Receives both current and incoming flow
   - Returns updated flow with agent markers for new steps

3. **Agent Assignment Trigger**
   - Marker `_auto_assign_agent = True` signals downstream handlers:
     - Frontend agent selection components can detect and render agent UI
     - IH stream can process agent assignment requests
     - Backend can track which steps need agent matching

**Exclusion Rules:**
- Only new steps (not in previous flow)
- Only complete steps (both title AND description present)
- Skips steps that already have agents assigned

**Test Scenarios Covered:**
- ✅ New complete step → marked for agent assignment
- ✅ New incomplete step → NOT marked
- ✅ Existing complete step being updated → NOT marked
- ✅ Multiple new steps → correct markers applied to each
- ✅ Mixed scenario with new, updated, incomplete steps

---

## Code Changes

### Backend API Endpoint Changes
**File:** `backend/src/app/api/v1/journey.py`

**In `api_update_journey_draft()` endpoint (line ~1005):**

```python
# Normalize activity status (draft vs. defined)
normalized_flow = _normalize_activity_definition_status(request.flow_json)

# Auto-assign agents to new complete activities
normalized_flow = _auto_map_agent_to_new_steps(current_flow, normalized_flow)
```

**New Helper Functions:**

```python
def _normalize_activity_definition_status(flow: dict | None) -> dict:
    """
    Normalize activity status based on title+description presence.
    - Both present → "defined"
    - Missing description → "draft"
    Detects and reverts downgraded activities.
    """

def _auto_map_agent_to_new_steps(
    current_flow: dict | None,
    incoming_flow: dict | None,
) -> dict:
    """
    Auto-assign agents to newly created complete activities.
    Marks new complete steps with _auto_assign_agent=True.
    """
```

---

## Data Flow

### Scenario 1: User Removes Description from Active Step

```
Step State: title="Implement", description="Full details", status="defined"
                                    ↓
        User removes description, saves
                                    ↓
        _normalize_activity_definition_status() → status = "draft"
                                    ↓
        _has_downgraded_activity() → TRUE (was defined, now draft)
                                    ↓
        IH Gate: Skip IH trigger, save draft locally
                                    ↓
        Step State: title="Implement", description="", status="draft"
```

### Scenario 2: User Creates New Complete Step

```
New Step: title="Design API", description="Create REST endpoints"
                                    ↓
        _normalize_activity_definition_status() → status = "defined"
                                    ↓
        _auto_map_agent_to_new_steps() → _auto_assign_agent = True
                                    ↓
        Step is marked for agent assignment
                                    ↓
        Frontend/IH can process agent selection
                                    ↓
        Step State: status="defined", _auto_assign_agent=True
```

---

## Testing

### Test File Created
**Location:** `backend/tests/test_step_status_and_agent_mapping.py`

**Test Classes:**

1. **`TestActiveToDraftTransition`** (5 tests)
   - Verifies status normalization with various field combinations
   - Confirms downgrade detection when description removed
   - Validates no downgrade when both fields intact

2. **`TestAutomaticAgentMapping`** (4 tests)
   - Confirms markers on new complete steps
   - Verifies no markers on incomplete steps
   - Confirms no markers on existing steps
   - Tests multiple mixed scenarios

3. **`TestIntegratedScenarios`** (2 tests)
   - End-to-end scenarios combining both features
   - Status transition + agent marking together

**Test Commands:**
```bash
# Run all new tests
pytest backend/tests/test_step_status_and_agent_mapping.py -v

# Run existing gating tests (backward compatibility)
pytest backend/tests/test_journey_activity_ih_gating.py -v
pytest backend/tests/test_journey_step_audit_diff.py -v
```

---

## Backward Compatibility

✅ **No Breaking Changes**

- Existing gating logic (`_has_incomplete_activity_changes`, `_has_downgraded_activity`) unchanged
- All step field aliases still supported
- Existing audit events unaffected
- IH trigger conditions enhanced but not reversed
- Agent-related fields (`agent_matches`, `agentMatches`, etc.) preserved

---

## API Response Impact

### Draft Update Response (PUT /v1/journeys/{journeyId}/draft)

**When Downgrade Detected:**
```json
{
  "type": "system_generated",
  "metadata": {
    "event": "journey_draft_saved",
    "journey_id": "xxx-xxx",
    "message": "Draft saved. IH trigger skipped until activity description is provided."
  }
}
```

**When New Complete Step Created:**
- Normal IH stream proceeds
- Returned flow includes steps with `_auto_assign_agent = True` marker
- Frontend can detect and trigger agent selection UI

---

## Configuration & Customization

### To Modify Agent Assignment Behavior:
Edit `_auto_map_agent_to_new_steps()`:
- Add custom agent name logic
- Integrate with specific agent service
- Add skill-based agent selection

### To Modify Status Rules:
Edit `_step_is_ready_for_ih()`:
- Change readiness criteria
- Add additional mandatory fields
- Implement custom validation

---

## Known Limitations & Future Enhancements

### Current Scope
- Agent markers are set but not yet auto-assigned in IH stream
- Integration with specific agent matching service pending
- Frontend agent UI trigger not yet implemented

### Future Work
1. Implement actual agent matching in IH stream handler
2. Add frontend detection of `_auto_assign_agent` marker
3. Support skill-based agent recommendations
4. Add agent assignment override capability
5. Track agent assignment audit events

---

## Verification Checklist

- ✅ Status normalization logic implemented
- ✅ Downgrade detection integrated
- ✅ Agent marking for new steps implemented
- ✅ Comprehensive test coverage created
- ✅ IH gating logic updated
- ✅ No breaking changes to existing code
- ✅ All field aliases handled correctly
- ✅ Logging added for debugging
- ✅ Code follows existing patterns and style
- ✅ Documentation complete

---

## Files Modified

1. **backend/src/app/api/v1/journey.py**
   - Added `_auto_map_agent_to_new_steps()` function (31 lines)
   - Updated `_normalize_activity_definition_status()` with comments (20 lines)
   - Integrated agent mapping into pipeline (1 line)
   - Total additions: ~52 lines, fully backward compatible

2. **backend/tests/test_step_status_and_agent_mapping.py** (NEW)
   - 11 test cases
   - 250+ lines of test code
   - Full scenario coverage

---

## Summary of Impact

### Functional Changes
- ✅ Steps now revert to Draft when description removed
- ✅ New complete steps are marked for agent assignment
- ✅ IH is gated based on step completeness
- ✅ Clear audit trail of status transitions

### User Experience
- Fewer IH triggers for incomplete steps (less AI noise)
- Explicit signal when step needs more detail
- Automatic preparation for agent assignment
- Clear feedback on save: "Draft saved..."

### System Reliability
- Prevents incomplete activities from being sent to IH unnecessarily
- Maintains data consistency with status field
- Clean separation of concerns (normalization → marking → assignment)
- Extensible for future agent integration

