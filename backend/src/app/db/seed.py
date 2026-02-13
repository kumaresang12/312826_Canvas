"""Seed data for local/dev. Used by lifespan (auto-seed, one-time) and scripts/seed_journey_draft.py."""

import json
import logging

from app.db.postgres import get_connection

logger = logging.getLogger(__name__)

# IDs matching GET /v1/journeys/{journey_id}/draft response
JOURNEY_ID = "1b6931e3-ad07-4298-aa19-4cf25845f117"
PROJECT_ID = "75a0dfaa-7375-43c3-9e5a-eabaf90371d2"
DRAFT_ID = "4ee803f3-553a-4750-b80a-9c0368910838"

FLOW_JSON = {
    "steps": [
        {
            "id": "step-1",
            "phaseId": "phase-1",
            "parentStepId": None,
            "order": 1,
            "stepIndex": 1,
            "title": "Discovery",
            "description": "Stakeholder and context discovery, requirements gathering.",
            "Step No.": "Step: 1",
            "Step Name": "Discovery",
            "Description": "Stakeholder and context discovery, requirements gathering.",
            "Pre-Requisite": None,
            "count": 4,
            "status": "completed",
            "stepType": "independent",
            "layout": {"rowIndex": 0},
            "agent": {"name": "Market Intelligence Agent", "model": ""},
            "users": [{"id": "u1", "name": "User A"}, {"id": "u2", "name": "User B"}],
            "documents": [{"id": "doc-1", "name": "AI Process.pdf"}],
        },
        {
            "id": "step-2",
            "phaseId": "phase-1",
            "parentStepId": None,
            "order": 2,
            "stepIndex": 2,
            "mapStepId": "step-1",
            "title": "North Star Definition",
            "description": "Define vision and success criteria.",
            "Step No.": "Step: 2",
            "Step Name": "North Star Definition",
            "Description": "Define vision and success criteria.",
            "Pre-Requisite": "Step: 1",
            "count": 3,
            "status": "completed",
            "stepType": "prerequisite",
            "layout": {"rowIndex": 1},
            "agent": {"name": "Market Intelligence Agent", "model": ""},
            "users": [{"id": "u3", "name": "User C"}],
            "documents": [],
        },
        {
            "id": "step-3",
            "phaseId": "phase-1",
            "parentStepId": None,
            "order": 3,
            "stepIndex": 3,
            "mapStepId": "step-2",
            "title": "Program Definition",
            "description": "Define program scope and structure.",
            "Step No.": "Step: 3",
            "Step Name": "Program Definition",
            "Description": "Define program scope and structure.",
            "Pre-Requisite": "Step: 2",
            "count": 4,
            "status": "completed",
            "stepType": "prerequisite",
            "layout": {"rowIndex": 2},
            "agent": {"name": "Market Intelligence Agent", "model": ""},
            "users": [],
            "documents": [],
        },
        {
            "id": "step-4",
            "phaseId": "phase-1",
            "parentStepId": None,
            "order": 4,
            "stepIndex": 4,
            "mapStepId": "step-3",
            "title": "Process Definition",
            "description": "Define engagement model and deliverables.",
            "Step No.": "Step: 4",
            "Step Name": "Process Definition",
            "Description": "Define engagement model and deliverables.",
            "Pre-Requisite": "Step: 3",
            "count": 6,
            "status": "completed",
            "stepType": "prerequisite",
            "layout": {"rowIndex": 3},
            "agent": {"name": "", "model": ""},
            "users": [],
            "documents": [],
        },
    ]
}


def is_journey_draft_seeded() -> bool:
    """Return True if the sample journey draft already exists (one-time seed already run)."""
    conn = None
    try:
        conn = get_connection()
        cur = conn.cursor()
        cur.execute(
            "SELECT 1 FROM journey_draft WHERE journey_id = %s::uuid LIMIT 1",
            (JOURNEY_ID,),
        )
        return cur.fetchone() is not None
    except Exception:
        return False
    finally:
        if conn:
            conn.close()


def seed_journey_draft(tenant_id: str = "eng-sandbox1") -> None:
    """Insert tenant, project, journey, and journey_draft so GET .../draft returns sample data."""
    conn = None
    try:
        conn = get_connection()
        conn.autocommit = False
        cur = conn.cursor()

        cur.execute(
            """
            INSERT INTO tenant (tenant_id, name)
            VALUES (%s, %s)
            ON CONFLICT (tenant_id) DO NOTHING
            """,
            (tenant_id, f"Tenant {tenant_id}"),
        )
        cur.execute(
            """
            INSERT INTO project (project_id, tenant_id, title, current_version, created_at, updated_at)
            VALUES (%s::uuid, %s, %s, 0, now(), now())
            ON CONFLICT (project_id) DO NOTHING
            """,
            (PROJECT_ID, tenant_id, "Canvas Project"),
        )
        cur.execute(
            """
            INSERT INTO journey (journey_id, project_id, status, created_at, updated_at)
            VALUES (%s::uuid, %s::uuid, 'DRAFT', now(), now())
            ON CONFLICT (journey_id) DO NOTHING
            """,
            (JOURNEY_ID, PROJECT_ID),
        )
        cur.execute(
            """
            INSERT INTO journey_draft (
                draft_id, journey_id, project_id,
                flow_json, flow_metadata, version, status, is_auto_save,
                user_id, locked_by, lock_expires_at, updated_at
            )
            VALUES (
                %s::uuid, %s::uuid, %s::uuid,
                %s::jsonb, '{}'::jsonb, 1, 'ACTIVE', true,
                NULL, NULL, NULL, now()
            )
            ON CONFLICT (draft_id) DO UPDATE SET
                flow_json = EXCLUDED.flow_json,
                flow_metadata = EXCLUDED.flow_metadata,
                version = EXCLUDED.version,
                status = EXCLUDED.status,
                is_auto_save = EXCLUDED.is_auto_save,
                updated_at = now()
            """,
            (DRAFT_ID, JOURNEY_ID, PROJECT_ID, json.dumps(FLOW_JSON)),
        )
        conn.commit()
        logger.info(
            "Seed journey draft: tenant=%s, project=%s, journey=%s, draft=%s",
            tenant_id,
            PROJECT_ID,
            JOURNEY_ID,
            DRAFT_ID,
        )
    except Exception as e:
        if conn:
            conn.rollback()
        logger.warning("Seed journey draft failed (tables may not exist yet): %s", e)
        raise
    finally:
        if conn:
            conn.close()
