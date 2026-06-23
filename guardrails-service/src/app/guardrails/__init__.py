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

import yaml
from jinja2 import Template

logger = logging.getLogger(__name__)

_PROMPT_RAILS: Any | None = None
_DOC_RAILS: Any | None = None
_LOCK = Lock()

# Prompt templates loaded from prompts.yml at bundle-build time.
# Keyed by task name, value is a compiled Jinja2 Template.
_PROMPT_TEMPLATES: dict[str, Template] = {}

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


def _load_prompt_templates(config_path: Path) -> None:
    """Load prompts.yml from *config_path* and compile each task's Jinja2 template."""
    prompts_file = config_path / "prompts.yml"
    if not prompts_file.exists():
        logger.warning("guardrails: prompts.yml not found at %s", prompts_file)
        return
    raw = yaml.safe_load(prompts_file.read_text())
    for entry in raw.get("prompts") or []:
        task = entry.get("task")
        content = entry.get("content", "")
        if task and content:
            _PROMPT_TEMPLATES[task] = Template(content)
    logger.info("guardrails: loaded %d prompt templates from %s", len(_PROMPT_TEMPLATES), prompts_file)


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
    context: dict | None = None,
    **kwargs,
) -> dict:
    """Render the named prompt template, call the LLM, return parsed JSON.

    The prompt instructs the model to reply with a single JSON object.
    Any non-JSON response or parse/call error returns ``{}`` — Colang
    ``if`` checks evaluate falsy on missing keys (deliberate fail-open).

    NeMo 0.22: ``llm_task_manager`` was removed; we render prompts from
    ``prompts.yml`` via compiled Jinja2 templates loaded at bundle build time.
    """
    template = _PROMPT_TEMPLATES.get(task)
    if template is None:
        logger.error("guardrails: no prompt template for task=%s", task)
        return {}

    try:
        prompt = template.render(**(context or {}))
    except Exception:
        logger.exception("guardrails: failed to render prompt for task=%s", task)
        return {}

    try:
        response = await llm.generate_async(prompt)
    except Exception:
        logger.exception("guardrails: LLM call failed for task=%s", task)
        return {}

    # NeMo 0.22 returns LLMResponse(content=str, ...)
    raw = response.content if hasattr(response, "content") else str(response)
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
    _load_prompt_templates(config_path)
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
