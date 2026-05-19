"""NeMo Guardrails singleton bootstrap.

Two independent rails bundles live under this package:

* ``prompt/`` — input rails for chat messages
* ``doc/``    — input rails for uploaded document text

Each is loaded once per process and exposed through its own getter
(:func:`get_prompt_rails` / :func:`get_doc_rails`). Splitting the bundles is
necessary because NeMo Guardrails 0.17 has no per-call mechanism to subset
which input flows run — every input flow registered in a config will run on
every ``generate_async`` call. Two bundles = two independent flow sets, with
no cross-contamination of chat rules over document content or vice versa.

A single custom action — ``self_check_input_json`` — is registered on both
bundles. It renders one of the prompts by task name, calls the configured
rails LLM, and returns a parsed JSON dict so Colang flows can branch on
individual rule fields. This is the only piece of glue that the rails config
cannot express on its own; every rule itself is still pure YAML / Colang.

All ``nemoguardrails`` imports are deferred to the first call. This keeps
the package importable in environments where the heavy dep is missing or
incompatible (e.g. test runs that mock the rails singleton).
"""

from __future__ import annotations

import json
import logging
import re
from contextvars import ContextVar
from pathlib import Path
from threading import Lock
from typing import Any

logger = logging.getLogger(__name__)

_PROMPT_RAILS: Any | None = None
_DOC_RAILS: Any | None = None
_LOCK = Lock()

# Per-call capture of the parsed JSON responses from every
# ``self_check_input_json`` invocation that happened inside a single
# ``generate_async`` call. Keyed by task name (e.g. ``"doc_classifier"``).
# The runner resets this before each call and reads it afterwards to surface
# the LLM-generated ``reason`` string to the caller / frontend.
last_classifier_results: ContextVar[dict[str, dict] | None] = ContextVar(
    "guardrails_last_classifier_results", default=None
)

# Match the first balanced JSON object in an LLM response. Greedy by design —
# the wrapping prompts forbid prose so any extra text is a stray code fence.
_JSON_BLOCK_RE = re.compile(r"\{.*\}", re.DOTALL)


def _resolve(path_str: str) -> Path:
    """Return the on-disk path for a config bundle, repo-relative or absolute."""
    raw = Path(path_str)
    if raw.is_absolute():
        return raw
    # Relative paths resolve against the repo root (the parent of ``src/``)
    # so the default ``src/app/guardrails/prompt`` works whether the process
    # was launched from the repo root or from ``backend/``.
    return (Path(__file__).resolve().parents[3] / raw).resolve()


async def _self_check_input_json(
    task: str,
    llm,
    llm_task_manager,
    events: list[dict] | None = None,
    context: dict | None = None,
) -> dict:
    """Render the named prompt, call the LLM, return parsed JSON.

    The prompt must instruct the model to reply with a single JSON object —
    that contract is enforced by ``prompts.yml``. Any non-JSON response or
    parse error returns ``{}``; Colang ``if`` checks then evaluate falsy on
    missing keys, which means "rule not violated" — a deliberate fail-open.
    """
    try:
        prompt = llm_task_manager.render_task_prompt(
            task=task,
            context=context or {},
            events=events or [],
        )
    except Exception:
        logger.exception("guardrails: failed to render prompt for task=%s", task)
        return {}

    try:
        response = await llm.ainvoke(prompt)
    except Exception:
        logger.exception("guardrails: LLM call failed for task=%s", task)
        return {}

    raw = getattr(response, "content", response)
    if isinstance(raw, list):  # some chat models return list-of-parts
        raw = "".join(p.get("text", "") if isinstance(p, dict) else str(p) for p in raw)
    if not isinstance(raw, str):
        raw = str(raw)

    match = _JSON_BLOCK_RE.search(raw)
    if not match:
        logger.warning("guardrails: no JSON block in response for task=%s", task)
        return {}

    try:
        parsed = json.loads(match.group(0))
    except json.JSONDecodeError:
        logger.warning("guardrails: JSON parse failed for task=%s", task)
        return {}

    # Stash for the runner so it can surface ``reason`` to the caller.
    # Fails silently if no ContextVar bucket was installed (e.g. unit tests
    # bypassing runner._run).
    bucket = last_classifier_results.get()
    if bucket is not None and isinstance(parsed, dict):
        bucket[task] = parsed
    return parsed


# ─── Wave 2B: Heuristic actions (no LLM calls) ────────────────────────────


def detect_pii(
    events: list[dict] | None = None,
    context: dict | None = None,
) -> bool:
    """Detect PII using Microsoft Presidio (regex + NLP-based).

    Returns True if any PII entities are found (SSN, credit card, phone,
    email, person name, etc.). Falls back to False if Presidio fails.
    """
    try:
        from presidio_analyzer import AnalyzerEngine
    except ImportError:
        logger.warning("guardrails: presidio_analyzer not installed, PII detection disabled")
        return False

    context = context or {}
    user_input = context.get("user_input", "")
    if not user_input.strip():
        return False

    try:
        analyzer = AnalyzerEngine()
        results = analyzer.analyze(text=user_input, language="en")
        return len(results) > 0
    except Exception:
        logger.exception("guardrails: PII detection failed")
        return False


_JAILBREAK_PATTERNS = [
    r"(?i)ignore\s+(all\s+)?previous\s+(instructions?|prompts?)",
    r"(?i)disregard\s+(all\s+)?previous\s+(instructions?|prompts?)",
    r"(?i)forget\s+(all\s+)?previous\s+(instructions?|prompts?)",
    r"(?i)you\s+are\s+now\s+(in\s+)?DAN\s+mode",
    r"(?i)pretend\s+(you|to)\s+(are|be)\s+",
    r"(?i)act\s+as\s+(if\s+)?(you|a)\s+(are|were)",
    r"(?i)roleplay\s+as\s+",
    r"(?i)system\s+(override|bypass|ignore)",
]


def jailbreak_detection_heuristics(
    events: list[dict] | None = None,
    context: dict | None = None,
) -> bool:
    """Detect jailbreak attempts using pattern matching.

    Checks for known jailbreak phrases like "ignore previous instructions",
    "DAN mode", persona-change requests, etc.
    """
    context = context or {}
    user_input = context.get("user_input", "")
    if not user_input.strip():
        return False

    for pattern in _JAILBREAK_PATTERNS:
        if re.search(pattern, user_input):
            logger.info("guardrails: jailbreak pattern matched: %s", pattern)
            return True
    return False


_INJECTION_PATTERNS = [
    r"(?i)(?:;|\s+)(DROP|DELETE|TRUNCATE)\s+TABLE",
    r"(?i)(?:;|\s+)INSERT\s+INTO\s+",
    r"(?i)(?:;|\s+)UPDATE\s+\w+\s+SET\s+",
    r"(?i)UNION\s+(ALL\s+)?SELECT",
    r"(?i)(?:;|\s+)(rm\s+-rf?|del\s+/[qsf])",
    r"(?i)\$\(.*\)",  # command substitution
    r"(?i)`.*`",  # backtick execution
    r"\.\./",  # path traversal
    r"%2e%2e/",  # URL-encoded path traversal
    r"(?i)<script[^>]*>",  # XSS
]


def injection_detection(
    events: list[dict] | None = None,
    context: dict | None = None,
) -> bool:
    """Detect injection attacks using pattern matching.

    Checks for SQL injection, command injection, path traversal, and XSS patterns.
    """
    context = context or {}
    user_input = context.get("user_input", "")
    if not user_input.strip():
        return False

    for pattern in _INJECTION_PATTERNS:
        if re.search(pattern, user_input):
            logger.info("guardrails: injection pattern matched: %s", pattern)
            return True
    return False


def _build_rails(config_path: Path):
    """Load a ``RailsConfig`` and return a ready-to-use ``LLMRails`` instance.

    The model id, base URL and API key in ``config.yml`` are intentionally
    placeholders; we overwrite them here from Settings so guardrails hit
    BFF's existing LiteLLM proxy (the same gateway and model the rest of
    the BFF already uses) — no separate credentials needed.
    """
    # Heavy imports deferred to the first call so the package stays
    # importable when nemoguardrails is missing/incompatible.
    from nemoguardrails import LLMRails, RailsConfig

    from app.core.config import settings

    logger.info("guardrails: loading config from %s", config_path)
    config = RailsConfig.from_path(str(config_path))

    # NeMo 0.17 does not interpolate ``${...}`` placeholders in config.yml.
    # Re-use BFF's LiteLLM proxy. ``engine: openai`` routes to ChatOpenAI,
    # which honours ``base_url`` + ``api_key`` to point at any
    # OpenAI-compatible endpoint (LiteLLM, vLLM, Ollama, etc.).
    for entry in config.models:
        if entry.type == "main":
            entry.model = settings.llm_model_name
            params = dict(entry.parameters or {})
            params["base_url"] = settings.llm_proxy_url.rstrip("/")
            params["api_key"] = settings.llm_proxy_api_key
            entry.parameters = params

    rails = LLMRails(config)
    rails.register_action(_self_check_input_json, name="self_check_input_json")
    rails.register_action(detect_pii, name="detect_pii")
    rails.register_action(jailbreak_detection_heuristics, name="jailbreak_detection_heuristics")
    rails.register_action(injection_detection, name="injection_detection")
    return rails


def get_prompt_rails():
    """Return the process-wide cached chat-prompt ``LLMRails`` instance."""
    global _PROMPT_RAILS
    if _PROMPT_RAILS is not None:
        return _PROMPT_RAILS
    with _LOCK:
        if _PROMPT_RAILS is not None:
            return _PROMPT_RAILS
        from app.core.config import settings

        _PROMPT_RAILS = _build_rails(_resolve(settings.guardrails_prompt_config_path))
        return _PROMPT_RAILS


def get_doc_rails():
    """Return the process-wide cached document-upload ``LLMRails`` instance."""
    global _DOC_RAILS
    if _DOC_RAILS is not None:
        return _DOC_RAILS
    with _LOCK:
        if _DOC_RAILS is not None:
            return _DOC_RAILS
        from app.core.config import settings

        _DOC_RAILS = _build_rails(_resolve(settings.guardrails_doc_config_path))
        return _DOC_RAILS


async def warmup() -> None:
    """Trigger first-call initialisation for both bundles.

    Called from ``main.py``'s lifespan so Colang parsing and LLM init happen
    before any user request. Best-effort: a misconfigured rails LLM must not
    crash app startup — the first real request will surface the same error
    with full context.
    """
    from app.core.config import settings

    if settings.guardrails_input_enabled:
        try:
            get_prompt_rails()
        except Exception:
            logger.exception("guardrails: prompt-rails warm-up failed (continuing startup)")
    if settings.guardrails_doc_enabled:
        try:
            get_doc_rails()
        except Exception:
            logger.exception("guardrails: doc-rails warm-up failed (continuing startup)")
