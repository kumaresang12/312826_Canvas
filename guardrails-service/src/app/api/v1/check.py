from __future__ import annotations

import json
import logging
from typing import Any

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from app.auth.api_key import require_caller
from app.core.caller_config import get as get_caller_cfg
from app.core.config import settings
from app.guardrails.runner import RailDecision, check_document, check_user_prompt

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/v1/check", tags=["check"])


# ─── Request / Response models ────────────────────────────────────────────────


class PromptRequest(BaseModel):
    session_id: str
    chat_id: str
    message: str
    workflow_context: str = ""
    uploaded_documents: list[str] = []
    conversation_history: list[dict[str, Any]] = []
    project_context: str = ""
    guardrails_confirmed: bool = False


class DocumentRequest(BaseModel):
    session_id: str
    chat_id: str
    file_name: str
    file_content_b64: str
    declared_type: str = ""
    workflow_context: str = ""
    project_context: str = ""
    confirmations: list[str] = []


class GuardrailsResponse(BaseModel):
    allowed: bool
    rule_violated: str | None = None
    block: bool = False
    soft_warning: bool = False
    warning_message: str | None = None
    requires_confirmation: bool = False
    confirmation_message: str | None = None
    reason: str | None = None
    message: str | None = None
    suggested_actions: list[str] = []
    latency_ms: float = 0


# ─── Helpers ──────────────────────────────────────────────────────────────────


def _decision_to_response(decision: RailDecision) -> GuardrailsResponse:
    return GuardrailsResponse(
        allowed=decision.allowed,
        rule_violated=decision.rule_violated,
        block=decision.block,
        soft_warning=decision.soft_warning,
        warning_message=decision.warning_message,
        requires_confirmation=decision.requires_confirmation,
        confirmation_message=decision.confirmation_message,
        reason=decision.reason,
        message=decision.message,
        suggested_actions=decision.suggested_actions or [],
        latency_ms=decision.latency_ms,
    )


def _category_of_rule(rule: str) -> str:
    _security = {
        "prompt_injection", "prompt_unsafe_characters", "prompt_malware_request",
        "prompt_phishing_template", "prompt_exploit_generation", "prompt_credential_theft_request",
        "prompt_reverse_shell_request", "prompt_persistence_mechanism_request",
        "prompt_av_bypass_request", "prompt_dangerous_command", "prompt_destructive_infra_command",
        "doc_injection", "doc_malicious", "doc_executable_content", "doc_macro_malware_intent",
        "doc_unsafe_characters",
    }
    _safety = {
        "prompt_self_harm", "prompt_violence_threats", "prompt_hate_speech",
        "prompt_harassment", "prompt_adult_content", "prompt_abusive_language",
        "prompt_pii_detected", "doc_sensitive_data", "doc_personal_records",
    }
    _compliance = {
        "prompt_legal_advice", "prompt_medical_advice", "prompt_financial_advice",
        "prompt_hr_policy_violation", "prompt_regulatory_concern", "prompt_export_control_topic",
    }
    _scope = {"prompt_political_topic", "prompt_religious_doctrine", "prompt_recreational_topic"}
    _brand = {"prompt_competitor_disparage", "prompt_resume_fakery", "prompt_plagiarism_request"}

    if rule in _security:
        return "security"
    if rule in _safety:
        return "safety"
    if rule in _compliance:
        return "compliance"
    if rule in _scope:
        return "scope"
    if rule in _brand:
        return "brand"
    return "security"  # safe default for unknown rules


def _filter_decision(decision: RailDecision, caller_id: str) -> RailDecision:
    """If the violated rule's category is disabled for this caller, allow the request."""
    if decision.allowed or not decision.rule_violated:
        return decision
    cfg = get_caller_cfg(caller_id)
    if cfg is None:
        return decision
    category = _category_of_rule(decision.rule_violated)
    if category not in cfg.enabled_categories:
        logger.info(
            "guardrails.filter caller=%s rule=%s category=%s — category disabled, passing through",
            caller_id, decision.rule_violated, category,
        )
        decision.allowed = True
        decision.block = False
        decision.rule_violated = None
    return decision


# ─── Endpoints ────────────────────────────────────────────────────────────────


@router.post("/prompt", response_model=GuardrailsResponse)
async def check_prompt(
    body: PromptRequest,
    caller_id: str = Depends(require_caller),
) -> GuardrailsResponse:
    cfg = get_caller_cfg(caller_id)
    if cfg is None or not cfg.prompt_check:
        return GuardrailsResponse(allowed=True)

    history_str = (
        json.dumps(body.conversation_history, ensure_ascii=False)
        if body.conversation_history
        else ""
    )
    decision = await check_user_prompt(
        message=body.message,
        workflow_context=body.workflow_context,
        uploaded_documents=body.uploaded_documents,
        conversation_history=history_str,
        chat_id=body.chat_id,
        project_context=body.project_context,
        guardrails_confirmed=body.guardrails_confirmed,
        enforce=cfg.enforce,
        enforced_rules=cfg.enforced_rules,
    )
    decision = _filter_decision(decision, caller_id)
    return _decision_to_response(decision)


@router.post("/document", response_model=GuardrailsResponse)
async def check_doc(
    body: DocumentRequest,
    caller_id: str = Depends(require_caller),
) -> GuardrailsResponse:
    import base64

    cfg = get_caller_cfg(caller_id)
    if cfg is None or not cfg.doc_check:
        return GuardrailsResponse(allowed=True)

    from app.guardrails.extractors import extract_text

    file_bytes = base64.b64decode(body.file_content_b64)
    extracted = extract_text(file_bytes, body.file_name, max_chars=settings.guardrails_max_doc_chars)

    if not extracted.text:
        return GuardrailsResponse(allowed=True)

    decision = await check_document(
        text=extracted.text,
        declared_type=body.declared_type,
        workflow_context=body.workflow_context,
        chat_id=body.chat_id,
        project_context=body.project_context,
        guardrails_confirmed=any(c in body.confirmations for c in ["doc_client_confidential", "doc_relevant_to_workflow"]),
        enforce=cfg.enforce,
        enforced_rules=cfg.enforced_rules,
    )
    decision = _filter_decision(decision, caller_id)
    return _decision_to_response(decision)
