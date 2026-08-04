"""AMS Ticket Details MCP UI generation for IH step output.

Triggered when the IH step named "Collect Ticket Details" completes.
Uses an LLM to transform the raw step output into an ``amsticketdetails``
MCP UI payload, then persists it as a ``mcp-ui`` visualization row.

No SSE is emitted — the frontend polls for visualizations per step and
renders the component when it finds a ``mcp-ui`` row.
"""

from __future__ import annotations

import json
import logging
import uuid
from typing import Any
from uuid import UUID

from app.core.llm_client import LLMClient

logger = logging.getLogger(__name__)


_TICKET_STEP_UI_SYSTEM_PROMPT = (
    "You receive structured output from an IT Service Management (ITSM) "
    "intelligence hub step that collected ticket details. Your task is to "
    "transform this into a JSON payload for an \"amsticketdetails\" UI component. "
    "Return JSON ONLY — no markdown fences, no prose, no explanation.\n\n"
    "Output schema:\n"
    "{\n"
    "  \"responseType\": \"ui\",\n"
    "  \"uiKind\": \"amsticketdetails\",\n"
    "  \"placement\": \"canvas\",\n"
    "  \"title\": \"<translate 'Ticket details' into the language of the incident short_description>\",\n"
    "  \"data\": {\n"
    "    \"incidentId\": \"<incident number e.g. INC0010001>\",\n"
    "    \"summary\": \"<short_description>\",\n"
    "    \"state\": \"<incident state>\",\n"
    "    \"priority\": \"<priority>\",\n"
    "    \"category\": \"<category>\",\n"
    "    \"applicationName\": \"<application / business service if available>\",\n"
    "    \"assignmentGroup\": \"<assignment_group display_value>\",\n"
    "    \"assignedTo\": \"<assigned_to display_value>\",\n"
    "    \"openedAt\": \"<opened_at>\",\n"
    "    \"updatedAt\": \"<sys_updated_on>\",\n"
    "    \"description\": \"<description>\",\n"
    "    \"relatedKnowledgeArticles\": [\n"
    "      {\"title\": \"<short_description>\", \"url\": \"\", \"summary\": \"<text snippet up to 200 chars>\"}\n"
    "    ],\n"
    "    \"relatedProblemRecords\": [\n"
    "      {\"problemId\": \"<number>\", \"title\": \"<short_description>\", \"status\": \"<state>\"}\n"
    "    ],\n"
    "    \"similarResolvedIncidents\": [\n"
    "      {\"incidentId\": \"<number>\", \"summary\": \"<short_description>\", \"priority\": \"<priority>\"}\n"
    "    ],\n"
    "    \"actions\": [\n"
    "      {\"label\": \"<short action label>\", \"prompt\": \"<suggested follow-up prompt for AI>\"}\n"
    "    ]\n"
    "  }\n"
    "}\n\n"
    "Mapping rules:\n"
    "- incidentId: incident.number\n"
    "- summary: incident.short_description\n"
    "- state: incident.state\n"
    "- priority: incident.priority\n"
    "- category: incident.category\n"
    "- assignmentGroup: incident.assignment_group.display_value (or string if not nested)\n"
    "- assignedTo: incident.assigned_to.display_value (or string if not nested)\n"
    "- openedAt: incident.opened_at\n"
    "- updatedAt: incident.sys_updated_on\n"
    "- description: incident.description (truncate to 1000 chars if long)\n"
    "- relatedKnowledgeArticles: from related_kb_articles array\n"
    "- relatedProblemRecords: from related_problems array\n"
    "- similarResolvedIncidents: from similar_incidents array\n"
    "- actions: generate 2-3 contextually relevant follow-up actions based on the incident data\n"
    "  (e.g. 'Summarize resolution steps', 'Check SLA status', 'Find related changes')\n"
    "- Omit any field that has no data (use empty arrays [] for list fields with no data).\n"
    "- incidentId and summary are REQUIRED — if missing, return null instead of the payload.\n"
    "LANGUAGE RULE: Detect the language of the incident short_description and description fields. "
    "Generate the title, all action labels, and action prompts in that same language. "
    "If the incident data is in English, use English. If it is in French, use French, and so on.\n"
)


def _extract_output_data(event_data: dict) -> dict | None:
    """Pull output_data from the merged IH event payload."""
    # event_data.result.output_data (primary)
    result = event_data.get("result") or {}
    if isinstance(result, str):
        try:
            result = json.loads(result)
        except Exception:
            result = {}
    output_data = result.get("output_data")
    if output_data:
        return output_data if isinstance(output_data, dict) else None

    # event_data.data.output_data (alternate path)
    data_field = event_data.get("data") or {}
    if isinstance(data_field, str):
        try:
            data_field = json.loads(data_field)
        except Exception:
            data_field = {}
    output_data = data_field.get("output_data")
    if output_data:
        return output_data if isinstance(output_data, dict) else None

    return None


def _parse_llm_output(raw: str | None) -> dict | None:
    """Parse LLM JSON response, stripping markdown fences if present."""
    if not raw or not str(raw).strip():
        return None
    text = str(raw).strip()
    if text.startswith("```"):
        text = text.strip("`")
        if text.lower().startswith("json"):
            text = text[4:].strip()
    try:
        parsed = json.loads(text)
    except json.JSONDecodeError:
        start = text.find("{")
        end = text.rfind("}")
        if start < 0 or end <= start:
            return None
        try:
            parsed = json.loads(text[start : end + 1])
        except json.JSONDecodeError:
            return None
    if not isinstance(parsed, dict):
        return None
    if parsed.get("uiKind") != "amsticketdetails":
        return None
    parsed.setdefault("responseType", "ui")
    return parsed


async def build_ticket_step_mcp_ui(
    event_data: dict,
    step_id: UUID | None,
    journey_id: Any,
    message_id: str | None,
) -> None:
    """Generate an amsticketdetails MCP UI payload via LLM and persist it.

    Reads IH output_data from *event_data*, calls the LLM, validates the
    response, and saves a ``mcp-ui`` visualization row.  Does NOT emit any
    SSE events.
    """
    output_data = _extract_output_data(event_data)
    if not output_data:
        logger.debug("ticket_step_ui: no output_data found in event_data — skipping")
        return

    # Limit payload size sent to LLM to avoid token overflow
    try:
        source_json = json.dumps(output_data, ensure_ascii=False)
        if len(source_json) > 8000:
            # Truncate description and KB article text fields to keep token count reasonable
            trimmed = dict(output_data)
            incident = dict(trimmed.get("incident") or {})
            if incident.get("description"):
                incident["description"] = str(incident["description"])[:1000]
            trimmed["incident"] = incident
            kb = trimmed.get("related_kb_articles") or []
            trimmed["related_kb_articles"] = [
                {**a, "text": str(a.get("text", ""))[:300]} for a in kb
            ]
            source_json = json.dumps(trimmed, ensure_ascii=False)
    except (TypeError, ValueError):
        logger.debug("ticket_step_ui: failed to serialize output_data — skipping")
        return

    client = LLMClient()
    try:
        raw = await client.complete(
            messages=[
                {"role": "system", "content": _TICKET_STEP_UI_SYSTEM_PROMPT},
                {"role": "user", "content": source_json},
            ],
            extra_body={"temperature": 0},
        )
    except Exception:
        logger.exception("ticket_step_ui: LLM call failed")
        return

    ui_payload = _parse_llm_output(raw or "")
    if not ui_payload:
        logger.warning("ticket_step_ui: LLM returned invalid or empty amsticketdetails payload")
        return

    # Resolve message UUID
    message_uuid: UUID | None = None
    if message_id:
        try:
            message_uuid = uuid.UUID(str(message_id))
        except Exception:
            pass

    try:
        from sqlmodel import Session  # noqa: PLC0415
        from app.db.engine import engine  # noqa: PLC0415
        from app.services.visualization_service import VisualizationService  # noqa: PLC0415

        if step_id is None:
            logger.debug("ticket_step_ui: step_id is None — cannot persist visualization")
            return

        with Session(engine) as session:
            existing = VisualizationService(session).get_latest_visualization_by_step_id(step_id)
            if existing is not None:
                existing_type = getattr(existing.get("visualization"), "visualization_type", None)
                if existing_type == "amsticketdetails":
                    logger.debug(
                        "ticket_step_ui: amsticketdetails visualization already exists for step=%s — skipping",
                        step_id,
                    )
                    return
            VisualizationService(session).store_visual_output(
                step_id=step_id,
                visualization_type="amsticketdetails",
                visualization_output=ui_payload,
                raw_output=event_data,
                journey_id=journey_id,
                message_id=message_uuid,
            )
        logger.info(
            "ticket_step_ui: saved amsticketdetails visualization for step=%s journey=%s",
            step_id,
            journey_id,
        )
    except Exception:
        logger.exception("ticket_step_ui: failed to persist mcp-ui visualization")
