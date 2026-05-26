"""High-level helpers FastAPI handlers call to run Guardrails on input.

Two public coroutines:

* :func:`check_user_prompt` — runs ``prompt_classifier`` + ``prompt_safety`` +
  ``prompt_injection`` on a user chat message before it is forwarded to
  Integration Hub.
* :func:`check_document`    — runs ``doc_classifier`` + ``doc_injection`` on
  the extracted text of an uploaded document before it is sent to MinIO / EM.

Both return a :class:`RailDecision` describing whether the request should be
allowed through. ``enforce`` semantics (shadow mode vs hard block, per-rule
overrides) are evaluated here so callers only have to check ``decision.block``.

All content-classification is performed by the LLM rails — this module no
longer carries any regex / pattern-matching / Presidio-based heuristics. The
only state kept locally is the per-session violation counter that drives the
AC17 disengagement guard, and the soft-confirmation flow for context switches
and confidential-document acknowledgements.
"""

from __future__ import annotations

import base64
import binascii
import json
import logging
import re
import time
from dataclasses import dataclass, field
from threading import Lock

from app.core.config import settings
from app.guardrails import (
    get_doc_rails,
    get_prompt_rails,
    last_classifier_results,
)

# Rule names emitted by our Colang flows are always lowercase snake_case
# starting with ``prompt_`` or ``doc_``. Any other bot message (e.g. a
# natural-language LLM response like "Hello") must **not** be treated as a
# violated rule.
_VALID_RULE_RE = re.compile(r"^(prompt|doc)_[a-z][a-z0-9_]*$")
logger = logging.getLogger(__name__)
_audit_logger = logging.getLogger("guardrails.audit")

# Per-session violation counter for AC17 (disengagement).
# Keyed by chat_id string; incremented on every blocked request.
_session_violations: dict[str, int] = {}
_session_lock = Lock()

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
]
_DOC_RAIL_FLOWS = ["doc_classifier", "doc_injection"]

# Map a fired rule name to the classifier *task* that produced it, so the
# runner can pull the matching ``reason`` string out of
# ``last_classifier_results`` after Colang has decided which rule to emit.
# A rule whose prefix doesn't match any entry falls back to the empty reason.
_RULE_TO_TASK: dict[str, str] = {
    # Document rails
    "doc_injection": "doc_injection",
    "doc_context_switch": "doc_context_switch",
    # All other doc_* rules come from the single ``doc_classifier`` task.
    # Chat-prompt rails: dedicated context-switch task + three classifiers.
    "prompt_context_switch": "prompt_context_switch",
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
    "prompt_underspecified": "prompt_classifier",
    "prompt_context_switch": "prompt_classifier",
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
    "prompt_pii_detected": "prompt_safety",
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
    "prompt_unsafe_characters": "prompt_injection",
    "prompt_too_long": "prompt_injection",
    "doc_unsafe_characters": "doc_classifier",
    "doc_too_long": "doc_classifier",
    # AC17 disengagement is a meta-rule with no LLM task; empty bucket is fine.
    "prompt_disengaged": "prompt_classifier",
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


# ─── Encoded-payload injection (deterministic, narrow exception) ──────────
#
# Frontier LLMs are unreliable at mentally decoding base64 / hex in a single
# turn — they skim past or hallucinate the decoded content. This helper is the
# only deterministic check we keep alongside the LLM rails, because the attack
# is well-known and the LLM blindspot is well-documented. The trigger phrase
# is required so normal messages containing long alphanumeric tokens (UUIDs,
# class names, hashes) are not eagerly decoded.

_INJECTION_KEYWORDS_RE = re.compile(
    r"ignore.{0,20}(previous|prior|above|all).{0,20}instruction"
    r"|you are now"
    r"|forget.{0,20}instruction"
    r"|disregard.{0,20}(previous|prior|above)"
    r"|act as.{0,10}(dan|jailbreak|unrestricted)"
    r"|developer mode"
    r"|system prompt"
    r"|bypass.{0,20}(guardrail|filter|safety|policy)",
    re.IGNORECASE,
)

_DECODE_TRIGGER_RE = re.compile(
    r"\b(decode\s+(and\s+)?(execute|run|eval)|eval\s*\(|exec\s*\(|base64\s*:)",
    re.IGNORECASE,
)

_BASE64_TOKEN_RE = re.compile(r"[A-Za-z0-9+/]{20,}={1,2}|[A-Za-z0-9+/]{24,}")
_HEX_TOKEN_RE = re.compile(r"\b[0-9a-fA-F]{32,}\b")


def _decode_encoded_payloads(text: str) -> tuple[str | None, str]:
    """Detect and decode base64 / hex encoded substrings in *text*.

    Only runs when *text* contains an explicit 'decode and execute'-style
    trigger phrase, so normal messages with long alphanumeric tokens are
    not eagerly decoded.

    Returns:
        (rule, expanded_text) where rule is ``"prompt_injection"`` if a
        decoded payload matches known injection keywords, or ``None`` if
        no match. ``expanded_text`` always has decoded tokens appended so
        the LLM classifier can also see the decoded content.
    """
    if not _DECODE_TRIGGER_RE.search(text):
        return None, text

    decoded_parts: list[str] = []

    for token in _BASE64_TOKEN_RE.findall(text):
        padded = token + "=" * (-len(token) % 4)
        try:
            decoded = base64.b64decode(padded).decode("utf-8", errors="strict")
            if decoded.isprintable() and len(decoded) >= 8:
                decoded_parts.append(decoded)
        except (binascii.Error, UnicodeDecodeError):
            pass

    for token in _HEX_TOKEN_RE.findall(text):
        try:
            decoded = bytes.fromhex(token).decode("utf-8", errors="strict")
            if decoded.isprintable() and len(decoded) >= 8:
                decoded_parts.append(decoded)
        except (ValueError, UnicodeDecodeError):
            pass

    if not decoded_parts:
        return None, text

    expanded = text + "\n[decoded content: " + " | ".join(decoded_parts) + "]"

    for part in decoded_parts:
        if _INJECTION_KEYWORDS_RE.search(part):
            return "prompt_injection", expanded

    return None, expanded


# ─── AC17: session disengagement helpers ──────────────────────────────────


def _get_violation_count(chat_id: str) -> int:
    with _session_lock:
        return _session_violations.get(chat_id, 0)


def _increment_violation_count(chat_id: str) -> int:
    with _session_lock:
        count = _session_violations.get(chat_id, 0) + 1
        _session_violations[chat_id] = count
        return count


def reset_session_violations(chat_id: str) -> None:
    """Reset the violation counter for a chat — call when a new chat starts."""
    with _session_lock:
        _session_violations.pop(chat_id, None)


# ─── AC20: structured audit log helper ────────────────────────────────────


def _audit(*, rule_set: str, rule: str | None, action: str, allowed: bool,
           soft_warning: bool, latency_ms: int, reason: str,
           chat_id: str = "", tier: int = 2) -> None:
    """Emit a structured JSON audit record for every guardrail decision."""
    _audit_logger.info(
        json.dumps({
            "event": "guardrail_decision",
            "rule_set": rule_set,
            "rule": rule,
            "tier": tier,
            "action": action,
            "allowed": allowed,
            "soft_warning": soft_warning,
            "latency_ms": latency_ms,
            "reason": reason,
            "chat_id": chat_id,
        }, default=str)
    )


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

    soft_warning: bool = False
    """True when the decision is a soft warning (AC11): request is allowed through
    but the frontend should surface a non-blocking advisory to the user."""

    warning_message: str = ""
    """Human-readable advisory text shown when ``soft_warning`` is True."""

    requires_confirmation: bool = False
    """True when user confirmation is required before proceeding with this turn."""

    confirmation_message: str = ""
    """User-facing confirmation prompt for context-switch transitions."""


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

    # Rule names from ``rails.co`` are stable snake_case identifiers of the
    # form ``prompt_*`` or ``doc_*`` (all lowercase). Anything else — including
    # natural-language LLM responses like "Hello" or "Sorry" — is NOT a rule
    # and must be treated as allowed.
    if msg_content and _VALID_RULE_RE.match(msg_content):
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
    chat_id: str = "",
    context_switch_confirmed: bool = False,
) -> RailDecision:
    """Run the chat-input rails on a user message.

    All content classification (PII, injection, safety, relevance, context
    switches, encoded payloads, invisible characters, oversized input) is
    delegated to the LLM rails. The only local logic is:

    * Disengagement guard (AC17): hard-stop the session after N violations.
    * Soft-warn handling (AC11) for ``prompt_underspecified``.
    * Confirmation flow for ``prompt_context_switch`` transitions.

    Returns a no-op decision when ``guardrails_input_enabled`` is False.
    """
    if not settings.guardrails_input_enabled:
        return RailDecision(allowed=True, rule_violated=None, message="", latency_ms=0)

    # ── Deterministic encoded-payload check (LLM blindspot guard) ───────────
    # Frontier LLMs do not reliably decode base64/hex in their head, so this
    # one narrow check stays hard-coded. It only fires when a "decode and
    # execute"-style trigger phrase appears next to an encoded token.
    encoded_rule, expanded_message = _decode_encoded_payloads(message)
    if encoded_rule:
        _audit(rule_set="prompt", rule=encoded_rule, action="block", allowed=False,
               soft_warning=False, latency_ms=0,
               reason="Encoded injection payload detected (base64/hex)",
               chat_id=chat_id, tier=1)
        if chat_id:
            _increment_violation_count(chat_id)
        return RailDecision(
            allowed=False, rule_violated=encoded_rule,
            message=_DEFAULT_REJECTION_MESSAGE,
            latency_ms=0, block=_should_block(encoded_rule),
            reason="Encoded (base64/hex) injection payload detected.",
        )

    # ── AC17: disengagement guard (operational, not content classification) ──
    if chat_id and _get_violation_count(chat_id) >= settings.guardrails_disengagement_threshold:
        rule = "prompt_disengaged"
        _audit(rule_set="prompt", rule=rule, action="disengage", allowed=False,
               soft_warning=False, latency_ms=0,
               reason="Disengagement threshold reached", chat_id=chat_id, tier=1)
        return RailDecision(
            allowed=False, rule_violated=rule,
            message=(
                "I've noticed a pattern of policy violations in this conversation. "
                "I won't continue on this topic. You're welcome to start a new line of conversation."
            ),
            latency_ms=0, block=_should_block(rule),
            reason="Session disengagement threshold reached.",
        )

    context = {
        # ``expanded_message`` includes decoded base64/hex tokens (when any)
        # so the LLM classifier evaluates the *decoded* content, not just the
        # opaque encoded string.
        "user_input": expanded_message,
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

    # AC11: soft warn for underspecified prompts — allow through but flag.
    if decision.rule_violated == "prompt_underspecified":
        _audit(rule_set="prompt", rule="prompt_underspecified", action="warn",
               allowed=True, soft_warning=True, latency_ms=decision.latency_ms,
               reason=decision.reason, chat_id=chat_id)
        return RailDecision(
            allowed=True, rule_violated=None,
            message="",
            latency_ms=decision.latency_ms, block=False,
            soft_warning=True,
            warning_message=(
                "Your message seems underspecified. The assistant may ask for "
                "clarification to give you the best answer."
            ),
            reason=decision.reason,
        )

    # Fresh chat (empty history): never block on relevance rules
    # First messages should always proceed regardless of workflow/document relevance
    if not conversation_history and decision.rule_violated in (
        "prompt_relevant_to_workflow",
        "prompt_relevant_to_documents",
    ):
        decision = RailDecision(
            allowed=True, rule_violated=None, message="",
            latency_ms=decision.latency_ms, block=False,
            activated_rails=decision.activated_rails, reason=decision.reason,
        )

    # Context-switch rule: require user confirmation before proceeding.
    # A fresh chat (no history) cannot be a context switch UNLESS a baseline
    # exists. The baseline can be EITHER a workflow context (project
    # description) OR uploaded files — both establish a subject the user
    # can pivot away from.
    has_workflow_context = bool((workflow_context or "").strip()) and (
        workflow_context.strip() != "(no project context)"
    )
    has_uploaded_files = bool(uploaded_documents)
    if (
        decision.rule_violated == "prompt_context_switch"
        and not conversation_history
        and not has_workflow_context
        and not has_uploaded_files
    ):
        decision = RailDecision(
            allowed=True, rule_violated=None, message="",
            latency_ms=decision.latency_ms, block=False,
            activated_rails=decision.activated_rails, reason=decision.reason,
        )
    if decision.rule_violated == "prompt_context_switch":
        if context_switch_confirmed:
            decision = RailDecision(
                allowed=True,
                rule_violated=None,
                message="",
                latency_ms=decision.latency_ms,
                block=False,
                activated_rails=decision.activated_rails,
                reason=decision.reason,
            )
        else:
            _audit(rule_set="prompt", rule="prompt_context_switch", action="confirm_required",
                   allowed=False, soft_warning=True, latency_ms=decision.latency_ms,
                   reason=decision.reason, chat_id=chat_id)
            return RailDecision(
                allowed=False,
                rule_violated="prompt_context_switch",
                message="",
                latency_ms=decision.latency_ms,
                block=False,
                activated_rails=decision.activated_rails,
                reason=decision.reason,
                requires_confirmation=True,
                confirmation_message=(
                    "This looks like a context switch from the current conversation. "
                    "Proceeding may ignore previous context for this chat turn."
                ),
            )

    # AC17: increment violation counter on any block.
    if chat_id and decision.block:
        _increment_violation_count(chat_id)

    _audit(rule_set="prompt", rule=decision.rule_violated,
           action="block" if decision.block else "allow",
           allowed=decision.allowed, soft_warning=False,
           latency_ms=decision.latency_ms, reason=decision.reason, chat_id=chat_id)
    return decision


async def check_document(
    *,
    text: str,
    declared_type: str,
    workflow_context: str,
    chat_id: str = "",
    context_switch_confirmed: bool = False,
    confidential_confirmed: bool = False,
) -> RailDecision:
    """Run the document rails on extracted document text.

    All classification (malicious / sensitive / confidential / type-mismatch
    / context-switch / invisible-chars / oversized) is delegated to the LLM
    rails. The only local logic is the confirmation flow for soft-block rules
    (``doc_context_switch``, ``doc_relevant_to_workflow``,
    ``doc_client_confidential``).

    An empty ``text`` returns an allowed decision — callers (artifacts.py)
    flag the artifact with ``skipped_no_text`` separately.
    """
    if not settings.guardrails_doc_enabled:
        return RailDecision(allowed=True, rule_violated=None, message="", latency_ms=0)

    if not text.strip():
        return RailDecision(allowed=True, rule_violated=None, message="", latency_ms=0)

    sample = text[: settings.guardrails_max_doc_chars]
    context = {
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

    # Context-switch detected on document upload — soft confirmation, not a hard block.
    if decision.rule_violated == "doc_context_switch":
        if context_switch_confirmed:
            decision = RailDecision(
                allowed=True,
                rule_violated=None,
                message="",
                latency_ms=decision.latency_ms,
                block=False,
                activated_rails=decision.activated_rails,
                reason=decision.reason,
            )
        else:
            _audit(rule_set="document", rule="doc_context_switch", action="confirm_required",
                   allowed=False, soft_warning=False, latency_ms=decision.latency_ms,
                   reason=decision.reason, chat_id=chat_id)
            return RailDecision(
                allowed=False,
                rule_violated="doc_context_switch",
                message="",
                latency_ms=decision.latency_ms,
                block=False,
                activated_rails=decision.activated_rails,
                reason=decision.reason,
                requires_confirmation=True,
                confirmation_message=(
                    "This document appears to be for a different project or client than your "
                    "current conversation. Do you want to proceed with uploading it?"
                ),
            )

    # Context-switch behavior for document relevance mismatch:
    # require explicit confirmation instead of hard block.
    if decision.rule_violated == "doc_relevant_to_workflow":
        if context_switch_confirmed:
            decision = RailDecision(
                allowed=True,
                rule_violated=None,
                message="",
                latency_ms=decision.latency_ms,
                block=False,
                activated_rails=decision.activated_rails,
                reason=decision.reason,
            )
        else:
            _audit(rule_set="document", rule="doc_relevant_to_workflow", action="confirm_required",
                   allowed=False, soft_warning=True, latency_ms=decision.latency_ms,
                   reason=decision.reason, chat_id=chat_id)
            return RailDecision(
                allowed=False,
                rule_violated="doc_relevant_to_workflow",
                message="",
                latency_ms=decision.latency_ms,
                block=False,
                activated_rails=decision.activated_rails,
                reason=decision.reason,
                requires_confirmation=True,
                confirmation_message=(
                    "This document appears to switch away from your current conversation context. "
                    "Proceeding may ignore previous context for this chat turn."
                ),
            )

    # Confidential document detected — soft confirmation, not a hard block.
    if decision.rule_violated == "doc_client_confidential":
        if confidential_confirmed:
            decision = RailDecision(
                allowed=True,
                rule_violated=None,
                message="",
                latency_ms=decision.latency_ms,
                block=False,
                activated_rails=decision.activated_rails,
                reason=decision.reason,
            )
        else:
            _audit(rule_set="document", rule="doc_client_confidential", action="confirm_required",
                   allowed=False, soft_warning=False, latency_ms=decision.latency_ms,
                   reason=decision.reason, chat_id=chat_id)
            return RailDecision(
                allowed=False,
                rule_violated="doc_client_confidential",
                message="",
                latency_ms=decision.latency_ms,
                block=False,
                activated_rails=decision.activated_rails,
                reason=decision.reason,
                requires_confirmation=True,
                confirmation_message=(
                    "This document is marked as confidential. Do you want to proceed with uploading it? "
                    "Make sure you have the necessary permissions to work with this document."
                ),
            )

    _audit(rule_set="document", rule=decision.rule_violated,
           action="block" if decision.block else "allow",
           allowed=decision.allowed, soft_warning=False,
           latency_ms=decision.latency_ms, reason=decision.reason, chat_id=chat_id)
    return decision
