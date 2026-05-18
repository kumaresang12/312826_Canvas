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
import time
from dataclasses import dataclass, field

from app.core.config import settings
from app.guardrails import get_doc_rails, get_prompt_rails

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

    allowed = rule is None
    block = _should_block(rule)
    decision = RailDecision(
        allowed=allowed,
        rule_violated=rule,
        message=_DEFAULT_REJECTION_MESSAGE if rule else "",
        latency_ms=elapsed_ms,
        block=block,
        activated_rails=activated,
    )

    logger.info(
        "rail.decision rule_set=%s allowed=%s rule=%s block=%s latency_ms=%d enforce=%s",
        rule_set,
        allowed,
        rule,
        block,
        elapsed_ms,
        settings.guardrails_enforce,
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
    return await _run(
        user_input=message,
        flows=_PROMPT_RAIL_FLOWS,
        context_message=context,
        rule_set="prompt",
    )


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
    return await _run(
        user_input=sample,
        flows=_DOC_RAIL_FLOWS,
        context_message=context,
        rule_set="document",
    )
