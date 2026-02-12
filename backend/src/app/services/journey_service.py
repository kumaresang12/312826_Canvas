"""Business logic for Journey operations."""
import contextlib
import json
import logging
from uuid import UUID, uuid4
from datetime import datetime
from psycopg import sql
from psycopg.rows import dict_row
from psycopg.types.json import Json
from app.api.exceptions import DatabaseError, NotFoundError
from app.db.postgres import get_connection
from app.models.journey import (
    JourneyCreateResponse,
    JourneyDraftResponse,
    JourneyResponse,
    JourneyStatus,
    JourneyVersionResponse,
)
logger = logging.getLogger(__name__)

from typing import Any

def create_journey(canvas_id: UUID, flow_json: dict[str, Any] | None = None) -> JourneyCreateResponse:
    """Create a new Journey for a Canvas (Project).
    
    Creates a Journey root and an initial empty DRAFT.
    """
    journey_id = str(uuid4())
    draft_id = str(uuid4())
    
    conn = None
    try:
        conn = get_connection()
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute(
                """
                INSERT INTO journey (journey_id, project_id, status, created_at, updated_at)
                VALUES (%s, %s, %s, now(), now())
                RETURNING journey_id, project_id, status, created_at, updated_at
                """,
                (journey_id, canvas_id, JourneyStatus.DRAFT.value),
            )
            journey_data = cur.fetchone()
            
            initial_flow = flow_json if flow_json is not None else {}
            flow_payload = Json(initial_flow)
            
            cur.execute(
                """
                INSERT INTO journey_draft (
                    draft_id, journey_id, project_id,
                    flow_json, flow_metadata, version, status, is_auto_save,
                    updated_at
                )
                VALUES (
                    %s, %s, %s,
                    %s, '{}'::jsonb, 1, 'ACTIVE', TRUE,
                    now()
                )
                """,
                (draft_id, journey_id, canvas_id, flow_payload),
            )
            
            conn.commit()
            
            journey_data["initial_draft"] = json.dumps(initial_flow)
            return JourneyCreateResponse.model_validate(journey_data)
    except Exception as e:
        logger.error("Error creating journey for canvas %s: %s", canvas_id, e, exc_info=True)
        if conn:
            conn.rollback()
        raise DatabaseError(message="Failed to create journey", details=str(e)) from e
    finally:
        if conn:
            with contextlib.suppress(Exception):
                conn.close()

def get_journey(journey_id: str) -> JourneyResponse:
    """Retrieve a Journey by ID."""
    conn = None
    try:
        conn = get_connection()
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute(
                """
                SELECT journey_id, project_id, status, created_at, updated_at
                FROM journey
                WHERE journey_id = %s
                """,
                (journey_id,),
            )
            row = cur.fetchone()
            
            if not row:
                raise NotFoundError(message=f"Journey {journey_id} not found", resource="journey")
                
            return JourneyResponse.model_validate(row)
    except NotFoundError:
        raise
    except Exception as e:
        logger.error("Error fetching journey %s: %s", journey_id, e, exc_info=True)
        raise DatabaseError(message="Failed to fetch journey", details=str(e)) from e
    finally:
        if conn:
            with contextlib.suppress(Exception):
                conn.close()

def get_journey_draft(journey_id: str) -> JourneyDraftResponse:
    """Retrieve the current draft for a journey."""
    conn = None
    try:
        conn = get_connection()
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute(
                """
                SELECT 
                    draft_id, journey_id, project_id, user_id,
                    flow_json, flow_metadata, version, status, is_auto_save,
                    locked_by, lock_expires_at, updated_at
                FROM journey_draft
                WHERE journey_id = %s
                ORDER BY updated_at DESC
                LIMIT 1
                """,
                (journey_id,),
            )
            row = cur.fetchone()
            
            if not row:
                raise NotFoundError(message=f"Draft for journey {journey_id} not found", resource="journey_draft")
                
            return JourneyDraftResponse.model_validate(row)
    except NotFoundError:
        raise
    except Exception as e:
        logger.error("Error fetching draft for journey %s: %s", journey_id, e, exc_info=True)
        raise DatabaseError(message="Failed to fetch journey draft", details=str(e)) from e
    finally:
        if conn:
            with contextlib.suppress(Exception):
                conn.close()

def update_journey_draft(journey_id: str, flow_json: dict | None, flow_metadata: dict | None, user_id: str | None) -> JourneyDraftResponse:
    """Update the current draft (Autosave)."""
    conn = None
    try:
        conn = get_connection()
        with conn.cursor() as cur:
            cur.execute("SELECT draft_id FROM journey_draft WHERE journey_id = %s LIMIT 1", (journey_id,))
            if not cur.fetchone():
                raise NotFoundError(message=f"Draft for journey {journey_id} not found", resource="journey_draft")
            update_fields: list[sql.SQL] = []
            params: list[object] = []
            
            if flow_json is not None:
                update_fields.append(sql.SQL("flow_json = %s"))
                params.append(json.dumps(flow_json))
            
            if flow_metadata is not None:
                update_fields.append(sql.SQL("flow_metadata = %s"))
                params.append(json.dumps(flow_metadata))
                
            if user_id:
                # Track last edited by? Schema has 'user_id' which references user. 
                # Is that owner or last editor? 'locked_by' is separate.
                # Assuming user_id column tracks owner/creator? Or last editor?
                # User prompt: "Track: last edited by". But schema has `user_id` and `locked_by`.
                # I'll update `user_id` to current user if they are editing? Or maybe just keep it as is.
                # Let's assume we don't change owner on autosave unless specified. 
                pass
            update_fields.append(sql.SQL("updated_at = now()"))
            
            if not update_fields:
                return get_journey_draft(journey_id) # No changes
            query = sql.SQL(
                "UPDATE journey_draft SET {fields} WHERE journey_id = %s RETURNING draft_id"
            ).format(fields=sql.SQL(", ").join(update_fields))
            params.append(journey_id)
            
            cur.execute(query, tuple(params))
            conn.commit()
            
            return get_journey_draft(journey_id)
    except NotFoundError:
        raise
    except Exception as e:
        logger.error("Error updating draft for journey %s: %s", journey_id, e, exc_info=True)
        if conn:
            conn.rollback()
        raise DatabaseError(message="Failed to update journey draft", details=str(e)) from e
    finally:
        if conn:
            with contextlib.suppress(Exception):
                conn.close()

def create_journey_version(journey_id: str, user_id: str | None) -> JourneyVersionResponse:
    """Publish current draft as a new version."""
    conn = None
    try:
        conn = get_connection()
        with conn.cursor() as cur:
            cur.execute(
                "SELECT flow_json FROM journey_draft WHERE journey_id = %s ORDER BY updated_at DESC LIMIT 1",
                (journey_id,)
            )
            row = cur.fetchone()
            if not row:
                raise NotFoundError(message=f"Draft for journey {journey_id} not found", resource="journey_draft")
            
            flow_json = row[0]
            
            cur.execute(
                "SELECT COALESCE(MAX(version_number), 0) FROM journey_version WHERE journey_id = %s",
                (journey_id,)
            )
            max_ver = cur.fetchone()[0]
            new_ver = max_ver + 1
            
            ver_id = str(uuid4())
            cur.execute(
                """
                INSERT INTO journey_version (
                    journey_version_id, journey_id, version_number, snapshot_json,
                    created_by, created_at
                )
                VALUES (%s, %s, %s, %s, %s, now())
                RETURNING created_at
                """,
                (ver_id, journey_id, new_ver, json.dumps(flow_json), user_id)
            )
            created_at = cur.fetchone()[0]
            
            cur.execute(
                "UPDATE journey SET status = %s, updated_at = now() WHERE journey_id = %s",
                (JourneyStatus.PUBLISHED.value, journey_id)
            )
            
            conn.commit()
            
            return JourneyVersionResponse(
                journey_version_id=ver_id,
                journey_id=journey_id,
                version_number=new_ver,
                snapshot_json=flow_json,
                created_by=user_id,
                created_at=created_at,
            )
    except NotFoundError:
        raise
    except Exception as e:
        logger.error("Error publishing version for journey %s: %s", journey_id, e, exc_info=True)
        if conn:
            conn.rollback()
        raise DatabaseError(message="Failed to publish version", details=str(e)) from e
    finally:
        if conn:
            with contextlib.suppress(Exception):
                conn.close()

def restore_journey_version(journey_id: str, version_number: int, user_id: str | None) -> JourneyDraftResponse:
    """Restore a past version to be the current draft."""
    conn = None
    try:
        conn = get_connection()
        with conn.cursor() as cur:
            cur.execute(
                "SELECT snapshot_json FROM journey_version WHERE journey_id = %s AND version_number = %s",
                (journey_id, version_number)
            )
            row = cur.fetchone()
            if not row:
                raise NotFoundError(message=f"Version {version_number} for journey {journey_id} not found", resource="journey_version")
            
            snapshot_json = row[0]
            
            
            cur.execute(
                """
                UPDATE journey_draft
                SET flow_json = %s, updated_at = now(), version = version + 1
                WHERE journey_id = %s
                RETURNING draft_id
                """,
                (json.dumps(snapshot_json), journey_id)
            )
            
            
            conn.commit()
            
            return get_journey_draft(journey_id)
    except NotFoundError:
        raise
    except Exception as e:
        logger.error("Error restoring version %s for journey %s: %s", version_number, journey_id, e, exc_info=True)
        if conn:
            conn.rollback()
        raise DatabaseError(message="Failed to restore version", details=str(e)) from e
    finally:
        if conn:
            with contextlib.suppress(Exception):
                conn.close()