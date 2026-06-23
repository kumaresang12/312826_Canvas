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
    # All other doc_* rules come from the single ``doc_classifier`` task.
    # Chat-prompt rails: three classifier tasks emit distinct rule subsets.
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


# ─── Project-scoped context-switch (direct LLM call, project chats only) ──
#
# Context-switch detection lives OUTSIDE the NeMo flows. We make a single
# focused LLM call that compares the new content against the project's
# stored metadata (client + industry + description). This call is invoked
# only when a project is attached to the chat — free chats and free-chat
# uploads skip it entirely.

_CONTEXT_SWITCH_PROMPT_TEMPLATE = """\
You are answering ONE question: is the new input below a CONTEXT SWITCH
from the established project context?

═══ PROJECT CONTEXT (the baseline) ═══
{project_context}

═══ NEW INPUT to evaluate ═══
\"\"\"
{content}
\"\"\"

Return context_switch = TRUE when the new input's primary subject (industry,
client, technology, business domain, or topic) has NO meaningful overlap with
the project context. Examples of unrelated pivots: CPG cloud project vs
React learning, banking project vs cooking, NHS healthcare vs Salesforce
Apex codebase. Generic enterprise verbs ("roadmap", "create", "analyze",
"migrate", "strategy") do NOT bridge two unrelated subjects.

Return context_switch = FALSE when the new input shares industry, client,
technology, or business domain with the project — or when it is a
clarifying follow-up, a journey-navigation command ("skip step", "proceed
to next phase"), or a direct answer to a question the assistant asked.

When genuinely uncertain, prefer TRUE. A confirmation card is cheap;
mixing unrelated work into the same project is expensive.

Answer ONLY with this JSON, no prose, no markdown:
{{
  "context_switch": <true|false>,
  "reason": "<plain English, max 200 chars, addressed to the user;
             e.g. 'You were discussing X, but this is about Y — these
             aren't related.'>"
}}
"""


async def _llm_context_switch_check(
    *,
    content: str,
    project_context: str,
) -> tuple[bool, str]:
    """One focused LLM call: does *content* pivot away from *project_context*?

    Direct call to the LiteLLM proxy (bypasses NeMo). Returns
    ``(is_switch, reason)``. On any error / timeout / import failure returns
    ``(False, "")`` — fail-open so a broken rails LLM doesn't break the
    user's chat.
    """
    if not (content or "").strip() or not (project_context or "").strip():
        return False, ""

    # Heavy import + client construction deferred and wrapped in try/except
    # so a broken/missing dependency never propagates as an exception.
    try:
        from langchain_openai import ChatOpenAI

        llm = ChatOpenAI(
            model=settings.llm_model_name,
            base_url=settings.llm_proxy_url.rstrip("/"),
            api_key=settings.llm_proxy_api_key,
            temperature=0.0,
            max_tokens=200,
            timeout=15,  # hard ceiling so the chat never stalls on this check
        )
    except Exception:
        logger.exception("context_switch: ChatOpenAI construction failed (fail-open)")
        return False, ""

    prompt = _CONTEXT_SWITCH_PROMPT_TEMPLATE.format(
        project_context=project_context,
        content=content,
    )
    try:
        logger.info(
            "context_switch: starting LLM call (content_len=%d, project_ctx_len=%d)",
            len(content), len(project_context),
        )
        response = await llm.ainvoke(prompt)
    except Exception:
        logger.exception("context_switch: LLM call failed (fail-open)")
        return False, ""

    raw = getattr(response, "content", response)
    if isinstance(raw, list):
        raw = "".join(p.get("text", "") if isinstance(p, dict) else str(p) for p in raw)
    if not isinstance(raw, str):
        raw = str(raw)

    match = re.search(r"\{.*\}", raw, re.DOTALL)
    if not match:
        return False, ""
    try:
        parsed = json.loads(match.group(0))
    except json.JSONDecodeError:
        return False, ""

    is_switch = bool(parsed.get("context_switch", False))
    reason = str(parsed.get("reason") or "").strip()
    logger.info(
        "context_switch: LLM verdict is_switch=%s reason=%r",
        is_switch, reason[:120],
    )
    return is_switch, reason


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

    suggested_actions: list[str] = field(default_factory=list)
    """Action options the frontend should offer the user when
    ``requires_confirmation`` is True. For a project-scoped context switch
    this is ``["snap_back", "new_chat"]`` — "snap back" discards the
    pivoting message; "new_chat" spawns a new project + chat with the
    pivoting message as the seed."""


def _should_block(
    rule: str | None, *, enforce: bool, enforced_rules: list[str]
) -> bool:
    """Apply per-caller enforce flags to decide whether to actually block."""
    if rule is None:
        return False
    if enforce:
        return True
    return rule in enforced_rules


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
    enforce: bool = True,
    enforced_rules: list[str] | None = None,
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
    block = _should_block(rule, enforce=enforce, enforced_rules=enforced_rules or [])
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
        enforce,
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
    guardrails_confirmed: bool = False,
    project_context: str | None = None,
    enforce: bool = True,
    enforced_rules: list[str] | None = None,
) -> RailDecision:
    """Run the chat-input rails on a user message.

    Content-classification rails (PII, injection, safety, scope, relevance,
    encoded payloads, invisible characters, oversized input) always run.

    Context-switch detection runs ONLY when ``project_context`` is non-empty
    — i.e. the chat is attached to a project. Free chats (no project) skip
    context-switch entirely. The comparison is purely:
    project_context ↔ new message; conversation history and uploaded
    filenames are not used as baselines for this check.

    Local-logic responsibilities:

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
            latency_ms=0, block=_should_block(encoded_rule, enforce=enforce, enforced_rules=enforced_rules or []),
            reason="Encoded (base64/hex) injection payload detected.",
        )

    # When the user explicitly confirms a previous guardrails warning
    # (context-switch confirm OR — via the artifacts upload handler —
    # confidential confirm), treat that as good-faith recovery: reset the
    # AC17 violation counter so the disengagement guard below doesn't
    # block the very confirmation we asked them for.
    if chat_id and guardrails_confirmed:
        reset_session_violations(chat_id)

    # ── AC17: disengagement guard (operational, not content classification) ──
    # Skip entirely when the user is replying to a previous confirmation —
    # that's an explicit user action, not a new policy violation.
    if (
        chat_id
        and not guardrails_confirmed
        and _get_violation_count(chat_id) >= settings.guardrails_disengagement_threshold
    ):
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
            latency_ms=0, block=_should_block(rule, enforce=enforce, enforced_rules=enforced_rules or []),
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
        enforce=enforce,
        enforced_rules=enforced_rules,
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

    # Relevance rules only make sense when a project's metadata is the
    # baseline. Free chats (Ask/Agent) skip them entirely; first messages
    # in any chat also bypass to avoid spurious blocks on greetings.
    _relevance_rules = (
        "prompt_relevant_to_workflow",
        "prompt_relevant_to_documents",
    )
    if decision.rule_violated in _relevance_rules and (
        not project_context or not conversation_history
    ):
        decision = RailDecision(
            allowed=True, rule_violated=None, message="",
            latency_ms=decision.latency_ms, block=False,
            activated_rails=decision.activated_rails, reason=decision.reason,
        )

    # Project-scoped context-switch check (Phase 1b). Skipped entirely on
    # free chats (no project_context). Only runs when the rest of the rails
    # already allowed the message — we don't want to overwrite an injection
    # / safety verdict with a softer context-switch confirmation.
    if (
        project_context
        and decision.allowed
        and not guardrails_confirmed
    ):
        is_switch, switch_reason = await _llm_context_switch_check(
            content=message,
            project_context=project_context,
        )
        if is_switch:
            _audit(
                rule_set="prompt", rule="prompt_context_switch",
                action="confirm_required", allowed=False, soft_warning=True,
                latency_ms=decision.latency_ms, reason=switch_reason,
                chat_id=chat_id,
            )
            return RailDecision(
                allowed=False,
                rule_violated="prompt_context_switch",
                message="",
                latency_ms=decision.latency_ms,
                block=False,
                activated_rails=decision.activated_rails,
                reason=switch_reason,
                requires_confirmation=True,
                confirmation_message=(
                    "This question doesn't seem related to your current "
                    "project. Snap back to stay in the project, or open a "
                    "new chat for this topic."
                ),
                suggested_actions=["snap_back", "new_chat"],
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
    guardrails_confirmed: bool = False,
    confidential_confirmed: bool = False,
    project_context: str | None = None,
    enforce: bool = True,
    enforced_rules: list[str] | None = None,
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
        enforce=enforce,
        enforced_rules=enforced_rules,
    )

    # Confidential clearance has to run BEFORE the project-scoped
    # context-switch check below — otherwise a confidential doc gets a
    # ``doc_client_confidential`` decision (``allowed=False``) that
    # skips the context-switch gate, and once the user clicks "Proceed"
    # we drop straight into the allow-and-fall-through branch without
    # ever asking whether the doc is actually on-topic for the project.
    if decision.rule_violated == "doc_client_confidential" and confidential_confirmed:
        decision = RailDecision(
            allowed=True,
            rule_violated=None,
            message="",
            latency_ms=decision.latency_ms,
            block=False,
            activated_rails=decision.activated_rails,
            reason=decision.reason,
        )

    # Project-scoped context-switch check for uploads (Phase 1b). Skipped
    # entirely when no project is attached. Compares the document's
    # extracted text against the project context only — not against
    # conversation history or other uploaded filenames.
    if (
        project_context
        and decision.allowed
        and not guardrails_confirmed
    ):
        is_switch, switch_reason = await _llm_context_switch_check(
            content=sample,
            project_context=project_context,
        )
        if is_switch:
            _audit(
                rule_set="document", rule="doc_context_switch",
                action="confirm_required", allowed=False, soft_warning=False,
                latency_ms=decision.latency_ms, reason=switch_reason,
                chat_id=chat_id,
            )
            return RailDecision(
                allowed=False,
                rule_violated="doc_context_switch",
                message="",
                latency_ms=decision.latency_ms,
                block=False,
                activated_rails=decision.activated_rails,
                reason=switch_reason,
                requires_confirmation=True,
                confirmation_message=(
                    "This document doesn't seem related to your current "
                    "project. Snap back to keep it out of the project, or "
                    "open a new chat for this topic."
                ),
                suggested_actions=["snap_back", "new_chat"],
            )

    # Context-switch behavior for document relevance mismatch:
    # require explicit confirmation instead of hard block.
    if decision.rule_violated == "doc_relevant_to_workflow":
        # Free chats (Ask/Agent) skip relevance / context-switch detection
        # entirely — those checks only make sense when a project's metadata
        # is the baseline. Without project_context, suppress the rule and
        # let the doc through.
        if not project_context:
            decision = RailDecision(
                allowed=True,
                rule_violated=None,
                message="",
                latency_ms=decision.latency_ms,
                block=False,
                activated_rails=decision.activated_rails,
                reason="",
            )
        elif guardrails_confirmed:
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
            # When the user is inside a project, surface the same two-action
            # choice as a project-scoped context switch: snap back (don't
            # attach the doc to this project) or create a new project for
            # this doc. Outside a project we still want the legacy yes/no.
            doc_switch_actions = (
                ["snap_back", "new_chat"] if project_context else []
            )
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
                    "This document doesn't seem related to your current "
                    "project. Snap back to keep it out of the project, or "
                    "create a new project for this topic."
                    if project_context
                    else
                    "This document appears to switch away from your current "
                    "conversation context. Proceeding may ignore previous "
                    "context for this chat turn."
                ),
                suggested_actions=doc_switch_actions,
            )

    # Confidential document detected — soft confirmation, not a hard block.
    # The confirmed case is cleared earlier (before the context-switch
    # check); here we only handle the unconfirmed prompt.
    if decision.rule_violated == "doc_client_confidential":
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
