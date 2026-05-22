"""Pytest fixtures and module shims for the backend test suite.

The repo's ``.env`` (auto-loaded by pydantic-settings) declares keys that the
``Settings`` model does not. Pydantic v2 rejects unknown keys at construction
time. Production config-maps strip them, but tests on a dev machine inherit
them. To keep tests fast and isolated, we install a minimal fake of
``app.core.config`` into ``sys.modules`` *before* any test module imports it
— the real package and its submodules continue to import normally.
"""

from __future__ import annotations

import importlib
import sys
import types


def _install_fake_config() -> None:
    """Insert a stub ``app.core.config`` into ``sys.modules``.

    Real ``app`` and ``app.core`` packages are imported first so that other
    submodules like ``app.guardrails`` resolve through the normal import
    machinery. Only ``app.core.config`` is replaced with a stand-in that
    exposes the guardrails defaults the tests need.
    """
    # Triggers normal package discovery via PYTHONPATH; both __init__ files
    # are empty so this is side-effect free.
    importlib.import_module("app")
    importlib.import_module("app.core")

    if "app.core.config" in sys.modules:
        return

    module = types.ModuleType("app.core.config")

    class _FakeSettings:
        guardrails_input_enabled = True
        guardrails_doc_enabled = True
        guardrails_enforce = False
        guardrails_enforced_rules: list[str] = []
        guardrails_prompt_config_path = "src/app/guardrails/prompt"
        guardrails_doc_config_path = "src/app/guardrails/doc"
        guardrails_max_doc_chars = 6000
        guardrails_max_prompt_chars = 32000
        guardrails_disengagement_threshold = 3
        # BFF's LiteLLM proxy — also used by guardrails so no separate creds
        llm_proxy_url = "https://litellm.example.invalid"
        llm_proxy_api_key = "test-key"
        llm_model_name = "test-model"

        db_host = "localhost"
        db_port = 5432
        db_name = "canvas"
        db_user = "canvas"
        db_password = "canvas"
        db_sslmode = "prefer"
        debug = False

        def __getattr__(self, _name: str):
            return None

    module.settings = _FakeSettings()  # type: ignore[attr-defined]
    sys.modules["app.core.config"] = module


_install_fake_config()
