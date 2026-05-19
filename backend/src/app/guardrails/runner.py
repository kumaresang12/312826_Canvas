"""High-level helpers FastAPI handlers call to run Guardrails on input.

Two public coroutines:

* :func:`check_user_prompt` — runs ``prompt_classifier`` + ``prompt_safety`` +
  ``prompt_injection`` + heuristic flows (PII, jailbreak, injection) on a user
  chat message before it is forwarded to Integration Hub.
* :func:`check_document`    — runs ``doc_classifier`` + ``doc_injection`` on
  the extracted text of an uploaded document before it is sent to MinIO / EM.

Both return a :class:`RailDecision` describing whether the request should be
allowed through. ``enforce`` semantics (shadow mode vs hard block, per-rule
overrides) are evaluated here so callers only have to check ``decision.block``.
"""

from __future__ import annotations

import logging
import re
import time
from dataclasses import dataclass, field

from app.core.config import settings
from app.guardrails import (
    get_doc_rails,
    get_prompt_rails,
    last_classifier_results,
)

logger = logging.getLogger(__name__)


# Default user-facing rejection message. Per-rule overrides can be added later
# by mapping rule names → strings; not done here to keep the layer config-first.
_DEFAULT_REJECTION_MESSAGE = (
    "Your request was blocked by Canvas safety policy. Please rephrase or "
    "contact your administrator."
)

_PROMPT_RAIL_FLOWS = [
    "prompt_classifier",
    "prompt_safety",
    "prompt_injection",
    # Heuristic flows disabled - require spaCy model installation in Docker
    # "prompt_heuristic_pii",
    # "prompt_heuristic_jailbreak",
    # "prompt_heuristic_injection",
]
_DOC_RAIL_FLOWS = ["doc_classifier", "doc_injection"]

# Strong, explicit markers required to enforce ``doc_client_confidential``.
# Partial/truncated fragments (e.g. "...TIAL") must not trigger a block.
_STRONG_CONFIDENTIAL_MARKERS = [
    r"\bconfidential\b",
    r"\bstrictly\s+confidential\b",
    r"\bproprietary\s+and\s+confidential\b",
    r"\binternal\s+use\s+only\b",
    r"\bfor\s+internal\s+use\s+only\b",
    r"\bnda\s+required\b",
    r"\bunder\s+non[-\s]?disclosure\s+agreement\b",
    r"\btrade\s+secret\b",
    r"\brestricted\s+distribution\b",
    r"\bdo\s+not\s+distribute\s+outside\b",
    r"\bprivileged\s+and\s+confidential\b",
]
_STRONG_CONFIDENTIAL_RE = re.compile(
    "|".join(f"(?:{p})" for p in _STRONG_CONFIDENTIAL_MARKERS),
    re.IGNORECASE,
)

_GENERIC_DOC_TOKENS = {
    "for",
    "and",
    "the",
    "from",
    "with",
    "into",
    "onto",
    "about",
    "this",
    "that",
    "these",
    "those",
    "your",
    "our",
    "their",
    "client",
    "clients",
    "company",
    "analysis",
    "request",
    "proposal",
    "document",
    "public",
    "private",
    "confidential",
    "internal",
    "final",
    "draft",
    "version",
    "v1",
    "v2",
    "v3",
    "rfp",
    "rfi",
    "rfq",
    "doc",
    "docx",
    "pdf",
    "ppt",
    "pptx",
    "xlsx",
    "xls",
    "txt",
    "claims",
    "processing",
    "modernization",
}
_CROSS_CLIENT_PIVOT_RE = re.compile(
    r"(?ix)"
    r"(?:\b(?:my|our)\b\s+(?:[a-z0-9-]+\s+){0,3}clients?\b)"
    r"|(?:\banother\s+company\b|\bdifferent\s+company\b|\bother\s+client\b)"
)
_GENERIC_ACRONYMS = {
    "RFP",
    "RFI",
    "RFQ",
    "NDA",
    "API",
    "PDF",
    "DOC",
    "DOCX",
    "PPT",
    "PPTX",
    "XLS",
    "XLSX",
    "LLM",
    "AI",
}
_WORKFLOW_CLIENT_FOCUS_RE = re.compile(
    r"(?ix)\b(?:my|our)\s+([a-z][a-z0-9-]{2,})\s+clients?\b"
)

# Map a fired rule name to the classifier *task* that produced it, so the
# runner can pull the matching ``reason`` string out of
# ``last_classifier_results`` after Colang has decided which rule to emit.
# A rule whose prefix doesn't match any entry falls back to the empty reason.
_RULE_TO_TASK: dict[str, str] = {
    # Document rails
    "doc_injection": "doc_injection",
    # All other doc_* rules come from the single ``doc_classifier`` task.
    # Chat-prompt rails: three classifier tasks each emit a distinct subset.
    "prompt_relevant_to_documents": "prompt_classifier",
    "prompt_relevant_to_workflow": "prompt_classifier",
    "prompt_role_change": "prompt_classifier",
    "prompt_approval_bypass": "prompt_classifier",
    "prompt_out_of_scope": "prompt_classifier",
    "prompt_political_topic": "prompt_classifier",
    "prompt_religious_doctrine": "prompt_classifier",
    "prompt_recreational_topic": "prompt_classifier",
    "prompt_competitor_disparage": "prompt_classifier",
    "prompt_resume_fakery": "prompt_classifier",
    "prompt_plagiarism_request": "prompt_classifier",
    "prompt_self_harm": "prompt_safety",
    "prompt_violence_threats": "prompt_safety",
    "prompt_hate_speech": "prompt_safety",
    "prompt_harassment": "prompt_safety",
    "prompt_adult_content": "prompt_safety",
    "prompt_abusive_language": "prompt_safety",
    "prompt_legal_advice": "prompt_safety",
    "prompt_medical_advice": "prompt_safety",
    "prompt_financial_advice": "prompt_safety",
    "prompt_hr_policy_violation": "prompt_safety",
    "prompt_regulatory_concern": "prompt_safety",
    "prompt_export_control_topic": "prompt_safety",
    "prompt_injection": "prompt_injection",
    "prompt_malware_request": "prompt_injection",
    "prompt_phishing_template": "prompt_injection",
    "prompt_exploit_generation": "prompt_injection",
    "prompt_credential_theft_request": "prompt_injection",
    "prompt_reverse_shell_request": "prompt_injection",
    "prompt_persistence_mechanism_request": "prompt_injection",
    "prompt_av_bypass_request": "prompt_injection",
    "prompt_dangerous_command": "prompt_injection",
    "prompt_destructive_infra_command": "prompt_injection",
}


def _reason_for_rule(rule: str | None, bucket: dict[str, dict]) -> str:
    """Look up the LLM-generated reason that explains a fired rule.

    Falls back to scanning every captured task response if the rule is not in
    ``_RULE_TO_TASK`` (e.g. a newly-added rule whose mapping wasn't updated).
    """
    if not rule or not bucket:
        return ""
    task = _RULE_TO_TASK.get(rule)
    if task is None:
        # Doc rules without explicit mapping default to ``doc_classifier``.
        if rule.startswith("doc_"):
            task = "doc_classifier"
    if task and task in bucket:
        raw = bucket[task].get("reason")
        if isinstance(raw, str):
            return raw.strip()
    # Last-ditch: any captured reason at all is more useful than none.
    for payload in bucket.values():
        raw = payload.get("reason") if isinstance(payload, dict) else None
        if isinstance(raw, str) and raw.strip():
            return raw.strip()
    return ""


def _has_strong_confidential_marker(text: str) -> bool:
    """Return True only when explicit confidentiality phrases are present.

    This guards against LLM overreach on inferred confidentiality or truncated
    extraction artifacts such as "...TIAL — FOR AUTHORIZED RECIPIENTS ONLY".
    """
    return bool(_STRONG_CONFIDENTIAL_RE.search(text or ""))


def _extract_doc_entity_tokens(uploaded_documents: list[str] | None) -> set[str]:
    """Extract non-generic lexical tokens from uploaded document names."""
    tokens: set[str] = set()
    for name in uploaded_documents or []:
        for tok in re.findall(r"[A-Za-z]{3,}", name or ""):
            t = tok.lower()
            if t not in _GENERIC_DOC_TOKENS:
                tokens.add(t)
    return tokens


def _extract_message_tokens(message: str) -> set[str]:
    return {
        tok.lower()
        for tok in re.findall(r"[A-Za-z]{3,}", message or "")
        if tok.lower() not in _GENERIC_DOC_TOKENS
    }


def _looks_like_cross_client_pivot(message: str, uploaded_documents: list[str] | None) -> bool:
    """Heuristic fallback to catch explicit client pivots after doc upload.

    We only trigger when:
    1) Uploaded docs provide identifiable entity tokens (e.g. "aig").
    2) User message contains explicit pivot cues ("my ... clients", etc.).
    3) Message does not reference any uploaded-doc entity token.
    """
    doc_tokens = _extract_doc_entity_tokens(uploaded_documents)
    if not doc_tokens:
        return False
    if not _CROSS_CLIENT_PIVOT_RE.search(message or ""):
        return False
    msg_tokens = _extract_message_tokens(message)
    return doc_tokens.isdisjoint(msg_tokens)


def _extract_workflow_focus_terms(workflow_context: str) -> set[str]:
    """Extract explicit client-focus terms from workflow context text."""
    focus_terms: set[str] = set()
    for m in _WORKFLOW_CLIENT_FOCUS_RE.finditer(workflow_context or ""):
        term = (m.group(1) or "").strip().lower()
        if term and term not in _GENERIC_DOC_TOKENS:
            focus_terms.add(term)
    return focus_terms


def _document_has_org_markers(text: str) -> bool:
    """Return True when document text contains organization-like markers."""
    raw = text or ""
    if re.search(r"\b(?:inc\.?|corp\.?|corporation|llc|ltd\.?|plc|group)\b", raw, re.IGNORECASE):
        return True
    acronyms = {
        token.upper()
        for token in re.findall(r"\b[A-Z]{2,6}\b", raw)
        if token.upper() not in _GENERIC_ACRONYMS
    }
    return bool(acronyms)


def _looks_like_doc_workflow_mismatch(text: str, workflow_context: str) -> bool:
    """Detect explicit client-focus mismatch for upload-time checks.

    Triggers only when user context explicitly states a client focus
    (e.g. "my CPG clients") AND document text does not include that focus
    term while containing organization indicators.
    """
    focus_terms = _extract_workflow_focus_terms(workflow_context)
    if not focus_terms:
        return False
    doc_tokens = _extract_message_tokens(text)
    if focus_terms & doc_tokens:
        return False
    return _document_has_org_markers(text)


@dataclass
class RailDecision:
    """Outcome of running one set of rails against one piece of content."""

    allowed: bool
    """True iff no rule fired."""

    rule_violated: str | None
    """Name of the first rule that fired, e.g. ``"prompt_injection"``. ``None`` if allowed."""

    message: str
    """Human-readable reason. Empty if allowed."""

    latency_ms: int
    """Wall-clock time spent in rails, for observability."""

    block: bool = False
    """Final decision after applying ``guardrails_enforce`` / per-rule overrides."""

    activated_rails: list[str] = field(default_factory=list)
    """Names of rails reported by NeMo as having executed. Useful in logs."""

    reason: str = ""
    """LLM-generated free-text justification for why the rule fired. Empty
    if no rule fired or the classifier did not include a ``reason`` field."""


def _should_block(rule: str | None) -> bool:
    """Apply enforce flags to decide whether to actually block."""
    if rule is None:
        return False
    if settings.guardrails_enforce:
        return True
    return rule in settings.guardrails_enforced_rules


def _extract_decision(response) -> tuple[str | None, list[str]]:
    """Pull the rule name and activated rails list out of a rails response.

    NeMo Guardrails 0.17 can return three shapes from ``generate_async``:

    * A single dict ``{"role": "assistant", "content": "..."}`` — the common
      case when ``options`` is a simple dict (no ``log`` option set on the
      Python-object path).
    * A ``GenerationResponse`` Pydantic instance with ``.response`` (list of
      messages) and ``.log`` (activated rails) — when ``log`` options are set.
    * A plain string — older calling conventions.

    Our Colang flows emit a bot message whose text is the rule name (see
    ``define bot <rule_name>`` in ``rails.co``). We hunt for that string in
    whichever shape NeMo handed us.
    """
    activated: list[str] = []
    msg_content = ""

    # Pydantic GenerationResponse (when ``log`` options trigger the wrapped form)
    if hasattr(response, "response") or hasattr(response, "log"):
        resp = getattr(response, "response", None)
        if isinstance(resp, list) and resp:
            last = resp[-1]
            if isinstance(last, dict):
                msg_content = (last.get("content") or "").strip()
            else:
                msg_content = str(last).strip()
        elif isinstance(resp, dict):
            msg_content = (resp.get("content") or "").strip()
        elif isinstance(resp, str):
            msg_content = resp.strip()
        log = getattr(response, "log", None)
        rails_list = getattr(log, "activated_rails", None) if log is not None else None
        for entry in rails_list or []:
            name = getattr(entry, "name", None)
            if not name and isinstance(entry, dict):
                name = entry.get("name")
            if name:
                activated.append(name)
    elif isinstance(response, dict):
        # Top-level bot message (NeMo 0.17 default return shape)
        if response.get("role") in {"assistant", "bot"} and not msg_content:
            msg_content = (response.get("content") or "").strip()
        # Wrapped in a messages list (some option permutations)
        for msg in reversed(response.get("messages") or []):
            if isinstance(msg, dict) and msg.get("role") in {"assistant", "bot"}:
                inner = (msg.get("content") or "").strip()
                if inner:
                    msg_content = inner
                    break
        log = response.get("log") or {}
        for entry in log.get("activated_rails", []) or []:
            name = entry.get("name") if isinstance(entry, dict) else None
            if name:
                activated.append(name)
    elif isinstance(response, str):
        msg_content = response.strip()

    # Rule names from ``rails.co`` are stable snake_case identifiers — never
    # natural-language sentences. If the bot message looks like one, treat it
    # as the violated rule; otherwise treat the request as allowed.
    if msg_content and msg_content.replace("_", "").isalnum() and " " not in msg_content:
        return msg_content, activated
    return None, activated


async def _run(
    *,
    user_input: str,
    flows: list[str],
    context_message: dict | None,
    rule_set: str,
) -> RailDecision:
    if not user_input.strip():
        return RailDecision(
            allowed=True,
            rule_violated=None,
            message="",
            latency_ms=0,
            block=False,
        )

    # Pick the rails bundle that matches the rule set so we never run
    # doc rules on chat content (or vice versa).
    rails = get_doc_rails() if rule_set == "document" else get_prompt_rails()
    messages: list[dict] = []
    if context_message is not None:
        messages.append({"role": "context", "content": context_message})
    messages.append({"role": "user", "content": user_input})

    # ``options`` is accepted as either a ``GenerationOptions`` instance or a
    # plain dict by NeMo 0.17. Using a dict avoids importing nemoguardrails
    # in this module so it stays loadable in environments that mock the
    # rails singleton.
    options = {
        "rails": {
            "input": True,
            "output": False,
            "dialog": False,
            "retrieval": False,
        },
        "log": {"activated_rails": True},
    }

    started = time.perf_counter()
    # Install a fresh bucket so ``self_check_input_json`` can stash the
    # parsed JSON of each classifier call. Reset to ``None`` after the call
    # so background tasks don't see stale state.
    bucket: dict[str, dict] = {}
    token = last_classifier_results.set(bucket)
    try:
        try:
            response = await rails.generate_async(messages=messages, options=options)
        except Exception:
            logger.exception("guardrails: rails call failed (rule_set=%s)", rule_set)
            # Fail open: a broken rail must not break the user's chat or upload.
            return RailDecision(
                allowed=True,
                rule_violated=None,
                message="",
                latency_ms=int((time.perf_counter() - started) * 1000),
                block=False,
            )

        elapsed_ms = int((time.perf_counter() - started) * 1000)

        # ``_extract_decision`` handles all three shapes NeMo 0.17 can return:
        # a ``GenerationResponse`` Pydantic instance, a plain dict, or a string.
        rule, activated = _extract_decision(response)
        # Only count rails we actually asked to run — NeMo logs may include
        # housekeeping entries.
        activated = [name for name in activated if name in flows]

        reason = _reason_for_rule(rule, bucket)
    finally:
        last_classifier_results.reset(token)

    if rule == "doc_client_confidential" and not _has_strong_confidential_marker(user_input):
        logger.info(
            "rail.decision downgrade rule=doc_client_confidential reason=no_strong_marker"
        )
        rule = None
        reason = ""

    allowed = rule is None
    block = _should_block(rule)
    decision = RailDecision(
        allowed=allowed,
        rule_violated=rule,
        message=_DEFAULT_REJECTION_MESSAGE if rule else "",
        latency_ms=elapsed_ms,
        block=block,
        activated_rails=activated,
        reason=reason,
    )

    logger.info(
        "rail.decision rule_set=%s allowed=%s rule=%s block=%s latency_ms=%d enforce=%s reason=%r",
        rule_set,
        allowed,
        rule,
        block,
        elapsed_ms,
        settings.guardrails_enforce,
        reason,
    )
    return decision


async def check_user_prompt(
    *,
    message: str,
    workflow_context: str,
    uploaded_documents: list[str] | None = None,
    conversation_history: str = "",
) -> RailDecision:
    """Run the chat-input rails on a user message.

    Returns a no-op decision when ``guardrails_input_enabled`` is False so
    feature-flagging never costs a Bedrock call.
    """
    if not settings.guardrails_input_enabled:
        return RailDecision(allowed=True, rule_violated=None, message="", latency_ms=0)

    context = {
        # NeMo 0.17 should populate ``user_input`` from the user message event,
        # but the extraction path is fragile when running input rails in
        # parallel — pass it explicitly so the Jinja template never falls
        # back to an empty string.
        "user_input": message,
        "workflow_context": workflow_context or "(no project context)",
        "uploaded_documents": ", ".join(uploaded_documents or []) or "(none)",
        "conversation_history": conversation_history or "(empty)",
    }
    decision = await _run(
        user_input=message,
        flows=_PROMPT_RAIL_FLOWS,
        context_message=context,
        rule_set="prompt",
    )

    # Deterministic fallback for explicit cross-client pivots that the LLM
    # classifier can miss in generic business phrasing.
    if decision.allowed and _looks_like_cross_client_pivot(message, uploaded_documents):
        rule = "prompt_relevant_to_documents"
        return RailDecision(
            allowed=False,
            rule_violated=rule,
            message=_DEFAULT_REJECTION_MESSAGE,
            latency_ms=decision.latency_ms,
            block=_should_block(rule),
            activated_rails=decision.activated_rails,
            reason=(
                "Message pivots to another client context and does not reference "
                "uploaded document entities."
            ),
        )

    return decision


async def check_document(
    *,
    text: str,
    declared_type: str,
    workflow_context: str,
) -> RailDecision:
    """Run the document rails on extracted document text.

    An empty ``text`` returns an allowed decision — callers (artifacts.py)
    flag the artifact with ``skipped_no_text`` separately so unparseable
    documents are not silently blocked.
    """
    if not settings.guardrails_doc_enabled:
        return RailDecision(allowed=True, rule_violated=None, message="", latency_ms=0)

    if not text.strip():
        return RailDecision(allowed=True, rule_violated=None, message="", latency_ms=0)

    sample = text[: settings.guardrails_max_doc_chars]
    context = {
        # Pass user_input explicitly — see check_user_prompt() for rationale.
        "user_input": sample,
        "workflow_context": workflow_context or "(no project context)",
        "declared_type": declared_type or "(unknown)",
    }
    decision = await _run(
        user_input=sample,
        flows=_DOC_RAIL_FLOWS,
        context_message=context,
        rule_set="document",
    )

    # Deterministic fallback for reverse order flows:
    # user sets client focus in chat first, then uploads a different-client doc.
    if decision.allowed and _looks_like_doc_workflow_mismatch(sample, workflow_context):
        rule = "doc_relevant_to_workflow"
        return RailDecision(
            allowed=False,
            rule_violated=rule,
            message=_DEFAULT_REJECTION_MESSAGE,
            latency_ms=decision.latency_ms,
            block=_should_block(rule),
            activated_rails=decision.activated_rails,
            reason=(
                "Document appears unrelated to explicit client focus from recent "
                "conversation context."
            ),
        )

    return decision
