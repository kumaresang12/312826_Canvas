"""Step history endpoints."""

from __future__ import annotations

import logging
from datetime import datetime
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from psycopg.rows import dict_row

from app.api.exceptions import ForbiddenError, NotFoundError
from app.models.audit import (
	StepHistoryActor,
	StepHistoryAppliedFilters,
	StepHistoryEvent,
	StepHistoryOnBehalfOf,
	StepHistoryResponse,
	StepHistoryTrace,
	StepHistoryUser,
)
from app.services.audit_service import _derive_event_category

logger = logging.getLogger(__name__)

router = APIRouter()
security = HTTPBearer(auto_error=False)


def extract_tenant_and_user(credentials: HTTPAuthorizationCredentials | None):
	from app.core.security import extract_tenant_and_user as _extract_tenant_and_user

	return _extract_tenant_and_user(credentials)


def get_connection():
	from app.db.postgres import get_connection as _get_connection

	return _get_connection()


def get_project_entity(project_id: UUID, tenant_id: str, user_id: str):
	from app.services.project_service_new import get_project_entity as _get_project_entity

	return _get_project_entity(project_id, tenant_id, user_id)


def _load_username_map(*, connection, tenant_id: str, user_ids: list[str]) -> dict[str, str]:
	if not user_ids:
		return {}

	sql = """
		SELECT
			u.user_id,
			COALESCE(
				NULLIF(u.display_name, ''),
				NULLIF(u.name, ''),
				NULLIF(u.preferred_username, ''),
				NULLIF(CONCAT_WS(' ', u.given_name, u.family_name), ''),
				NULLIF(u.email, ''),
				u.user_id
			) AS username
		FROM "user" u
		WHERE u.tenant_id = %s
		  AND u.user_id = ANY(%s)
	"""

	with connection.cursor(row_factory=dict_row) as cursor:
		cursor.execute(sql, (tenant_id, user_ids))
		rows = cursor.fetchall()

	return {
		str(row.get("user_id")): str(row.get("username"))
		for row in rows
		if row.get("user_id") is not None and row.get("username") is not None
	}


def _load_active_team_member_ids(*, connection, tenant_id: str, project_id: str | None) -> set[str]:
	if not project_id:
		return set()

	sql = """
		SELECT team_members
		FROM project
		WHERE tenant_id = %s
		  AND project_id = %s::uuid
		  AND deleted_at IS NULL
		LIMIT 1
	"""

	with connection.cursor(row_factory=dict_row) as cursor:
		cursor.execute(sql, (tenant_id, project_id))
		row = cursor.fetchone() or {}

	team_members = row.get("team_members")
	if not isinstance(team_members, list):
		return set()

	return {
		str(member.get("user_id") or member.get("id")).strip()
		for member in team_members
		if isinstance(member, dict)
		and str(member.get("user_id") or member.get("id") or "").strip()
	}


def _normalize_step_section(value: str | None) -> str:
	normalized = str(value or "overview").strip().lower()
	if normalized in {"overview", "team_member", "agent", "execution"}:
		return normalized
	return "overview"


def _determine_user_active_status(
	user_id: str,
	rows: list[dict],
	active_user_ids: set[str],
) -> bool:
	"""Determine if a user is currently active in the step based on audit events.
	
	A user is considered active if:
	1. They are in the current project's active_user_ids AND
	2. Their most recent team_member event is NOT a removal event
	
	If they have been removed (team_member.removed event), they are marked inactive.
	"""
	user_id_normalized = str(user_id).strip()
	
	# Start with whether they're in the current project team members
	is_in_active_members = user_id_normalized in active_user_ids if active_user_ids else False
	
	# Find the most recent team_member event for this user
	most_recent_event_type = None
	most_recent_timestamp = None
	
	for row in rows:
		event_data = row.get("event_data") if isinstance(row.get("event_data"), dict) else {}
		event_type = str(row.get("event_type") or "").strip()
		
		# Check if this is a team_member event related to this user
		if "team_member" not in event_type.lower():
			continue
		
		timestamp = row.get("occurred_at")
		
		# Check if this event references this user (check fields_audited for assigned_user_id or removed_user_id)
		fields_audited = event_data.get("fields_audited") if isinstance(event_data.get("fields_audited"), dict) else {}
		assigned_user_id = str(fields_audited.get("assigned_user_id") or "").strip()
		removed_user_id = str(fields_audited.get("removed_user_id") or "").strip()
		
		if assigned_user_id == user_id_normalized or removed_user_id == user_id_normalized:
			if most_recent_timestamp is None or timestamp > most_recent_timestamp:
				most_recent_timestamp = timestamp
				most_recent_event_type = event_type
	
	# If the most recent team_member event is a removal, mark as inactive
	if most_recent_event_type and "removed" in most_recent_event_type.lower():
		return False
	
	# Otherwise, they're active if they're in the current project team members
	return is_in_active_members if is_in_active_members else True


def _build_actor(row: dict, username_map: dict[str, str], active_user_ids: set[str]) -> StepHistoryActor:
	event_data = row.get("event_data") if isinstance(row.get("event_data"), dict) else {}
	actor_data = event_data.get("actor") if isinstance(event_data.get("actor"), dict) else {}

	user_id = str(row.get("user_id")).strip() if row.get("user_id") is not None else None
	actor_id = str(actor_data.get("actor_id") or user_id or "system").strip()
	actor_username = str(actor_data.get("username") or username_map.get(actor_id) or actor_id or "System").strip()
	actor_type = str(actor_data.get("type") or ("user" if user_id else "system")).strip()

	on_behalf_of_data = actor_data.get("on_behalf_of") if isinstance(actor_data.get("on_behalf_of"), dict) else None
	on_behalf_of = None
	if on_behalf_of_data:
		obo_user_id = str(on_behalf_of_data.get("user_id") or "").strip()
		obo_username = str(on_behalf_of_data.get("username") or obo_user_id).strip()
		if obo_user_id or obo_username:
			on_behalf_of = StepHistoryOnBehalfOf(
				user_id=obo_user_id or obo_username,
				username=obo_username or obo_user_id,
			)

	actor_active = actor_data.get("active")
	active_lookup_id = user_id or (actor_id if actor_type == "user" else None)
	if active_lookup_id and active_user_ids:
		actor_active = active_lookup_id in active_user_ids
	elif actor_active is None and active_lookup_id:
		actor_active = True

	return StepHistoryActor(
		type=actor_type,
		actor_id=actor_id,
		username=actor_username,
		active=actor_active,
		on_behalf_of=on_behalf_of,
	)


def _build_step_history_event(row: dict, username_map: dict[str, str], active_user_ids: set[str]) -> StepHistoryEvent:
	event_data = row.get("event_data") if isinstance(row.get("event_data"), dict) else {}
	event_id = str(event_data.get("event_id") or row.get("id"))
	summary = str(event_data.get("summary") or event_data.get("message") or row.get("event_type") or "")
	event_type = str(
		event_data.get("event_type")
		or event_data.get("event_category")
		or _derive_event_category(event_type=str(row.get("event_type") or ""), event_data=event_data)
		or "configuration"
	).strip().lower()
	if event_type not in {"configuration", "execution"}:
		event_type = "configuration"

	sub_type = str(event_data.get("sub_type") or row.get("event_type") or "").strip()
	section = _normalize_step_section(event_data.get("section"))
	trace = StepHistoryTrace(
		trace_id=str(event_data.get("trace", {}).get("trace_id") or row.get("trace_id") or "") or None,
		request_id=str(event_data.get("trace", {}).get("request_id") or row.get("request_id") or "") or None,
	)
	if trace.trace_id is None and trace.request_id is None:
		trace = None

	# Merge fields_audited into content_metadata so callers can see exactly what changed
	fields_audited = event_data.get("fields_audited")
	existing_content_metadata = event_data.get("content_metadata") if isinstance(event_data.get("content_metadata"), dict) else {}
	if isinstance(fields_audited, dict) and fields_audited:
		content_metadata = {**existing_content_metadata, "fields_audited": fields_audited}
	elif existing_content_metadata:
		content_metadata = existing_content_metadata
	else:
		content_metadata = None

	return StepHistoryEvent(
		event_id=event_id,
		summary=summary,
		timestamp=row.get("occurred_at"),
		event_type=event_type,
		sub_type=sub_type,
		section=section,
		actor=_build_actor(row, username_map, active_user_ids),
		content_link=None,
		content_metadata=content_metadata,
		trace=trace,
	)


def _matches_filters(
	event: StepHistoryEvent,
	*,
	q: str | None,
	sections: list[str],
	actors: list[str],
	activity_types: list[str],
	start_date: datetime | None,
	end_date: datetime | None,
) -> bool:
	if q and q.lower() not in event.summary.lower():
		return False
	if sections and event.section.lower() not in sections:
		return False
	if activity_types and event.event_type.lower() not in activity_types:
		return False
	if actors:
		actor_candidates = {
			event.actor.actor_id.lower(),
			event.actor.username.lower(),
		}
		if event.actor.on_behalf_of is not None:
			actor_candidates.add(event.actor.on_behalf_of.user_id.lower())
			actor_candidates.add(event.actor.on_behalf_of.username.lower())
		if actor_candidates.isdisjoint(set(actors)):
			return False
	if start_date and event.timestamp < start_date:
		return False
	if end_date and event.timestamp > end_date:
		return False
	return True


@router.get("/{step_id}/audit-events", response_model=StepHistoryResponse, status_code=status.HTTP_200_OK)
async def get_step_history(
	step_id: str,
	journey_id: str | None = Query(default=None),
	step_name: str | None = Query(default=None),
	q: str | None = Query(default=None),
	sections: list[str] | None = Query(default=None),
	actors: list[str] | None = Query(default=None),
	activity_types: list[str] | None = Query(default=None),
	start_date: datetime | None = Query(default=None),
	end_date: datetime | None = Query(default=None),
	sort: str = Query(default="newest", pattern="^(newest|oldest)$"),
	limit: int = Query(default=50, ge=1, le=500),
	offset: int = Query(default=0, ge=0),
	credentials: HTTPAuthorizationCredentials | None = Depends(security),
) -> StepHistoryResponse:
	tenant_id, user_id = extract_tenant_and_user(credentials)

	normalized_sections = [str(item).strip().lower() for item in (sections or []) if str(item).strip()]
	normalized_actors = [str(item).strip().lower() for item in (actors or []) if str(item).strip()]
	normalized_activity_types = [str(item).strip().lower() for item in (activity_types or []) if str(item).strip()]

	step_identifier = str(step_id).strip()
	step_uuid: str | None = None
	try:
		step_uuid = str(UUID(step_identifier))
	except (TypeError, ValueError):
		step_uuid = None

	if step_uuid:
		sql = """
			SELECT
				id,
				event_type,
				user_id,
				resource_type,
				resource_id,
				project_id,
				journey_id,
				step_id,
				event_data,
				occurred_at,
				trace_id,
				request_id
			FROM audit_events
			WHERE tenant_id = %s
			  AND resource_type = 'step'
			  AND (step_id = %s::uuid OR resource_id = %s)
			ORDER BY occurred_at DESC
		"""
		sql_params = (tenant_id, step_uuid, step_identifier)
	else:
		sql = """
			SELECT
				id,
				event_type,
				user_id,
				resource_type,
				resource_id,
				project_id,
				journey_id,
				step_id,
				event_data,
				occurred_at,
				trace_id,
				request_id
			FROM audit_events
			WHERE tenant_id = %s
			  AND resource_type = 'step'
			  AND resource_id = %s
			ORDER BY occurred_at DESC
		"""
		sql_params = (tenant_id, step_identifier)

	connection = None
	try:
		connection = get_connection()
		with connection.cursor(row_factory=dict_row) as cursor:
			cursor.execute(sql, sql_params)
			rows = cursor.fetchall()

		user_ids = sorted(
			{
				str(row.get("user_id")).strip()
				for row in rows
				if row.get("user_id") is not None and str(row.get("user_id")).strip()
			}
		)

		resolved_project_id: str | None = None
		for row in rows:
			row_project_id = row.get("project_id")
			if row_project_id is not None and str(row_project_id).strip():
				resolved_project_id = str(row_project_id).strip()
				break

		if resolved_project_id is not None:
			# Use canonical project authorization checks for step audit visibility.
			get_project_entity(UUID(resolved_project_id), tenant_id, str(user_id))

		active_user_ids = _load_active_team_member_ids(connection=connection, tenant_id=tenant_id, project_id=resolved_project_id)

		# Load usernames for both audit-event actors AND all active team members
		all_user_ids_to_resolve = sorted(set(user_ids) | active_user_ids)
		username_map = _load_username_map(connection=connection, tenant_id=tenant_id, user_ids=all_user_ids_to_resolve)

		events = [_build_step_history_event(row, username_map, active_user_ids) for row in rows]
		filtered_events = [
			event
			for event in events
			if _matches_filters(
				event,
				q=q,
				sections=normalized_sections,
				actors=normalized_actors,
				activity_types=normalized_activity_types,
				start_date=start_date,
				end_date=end_date,
			)
		]

		reverse = sort == "newest"
		filtered_events.sort(key=lambda item: item.timestamp, reverse=reverse)
		total = len(filtered_events)
		paged_events = filtered_events[offset: offset + limit]

		resolved_step_name = step_name
		if resolved_step_name is None:
			for row in rows:
				event_data = row.get("event_data") if isinstance(row.get("event_data"), dict) else {}
				candidate = event_data.get("step_name")
				if isinstance(candidate, str) and candidate.strip():
					resolved_step_name = candidate.strip()
					break

		# Determine active status for each user based on audit events
		# Include both users from events and currently active team members
		all_user_ids_for_response = sorted(set(user_ids) | active_user_ids)
		users = [
			StepHistoryUser(
				user_id=user_id,
				username=username_map.get(user_id, user_id),
				active=_determine_user_active_status(user_id, rows, active_user_ids),
			)
			for user_id in all_user_ids_for_response
		]

		return StepHistoryResponse(
			project_id=resolved_project_id,
			journey_id=journey_id,
			step_id=step_identifier,
			step_name=resolved_step_name,
			total=total,
			limit=limit,
			offset=offset,
			sort=sort,
			applied_filters=StepHistoryAppliedFilters(
				query=q,
				sections=normalized_sections,
				actors=normalized_actors,
				activity_types=normalized_activity_types,
				start_date=start_date,
				end_date=end_date,
			),
			users=users,
			events=paged_events,
		)
	except ForbiddenError as exc:
		raise HTTPException(
			status_code=status.HTTP_403_FORBIDDEN,
			detail=exc.message,
		) from exc
	except NotFoundError as exc:
		raise HTTPException(
			status_code=status.HTTP_404_NOT_FOUND,
			detail=exc.message,
		) from exc
	except HTTPException:
		raise
	except Exception as exc:
		logger.error("Failed to fetch step history: %s", exc, exc_info=True)
		raise HTTPException(
			status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
			detail="Failed to fetch step history",
		) from exc
	finally:
		if connection is not None:
			try:
				connection.close()
			except Exception:
				logger.exception("Failed to close step history DB connection")
