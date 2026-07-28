"""
Print EXECUTION_PAYLOAD description translations (before → after).

Usage (from backend/):
  .\\.venv-test\\Scripts\\python.exe scripts\\demo_translate_execution_payload.py
  .\\.venv-test\\Scripts\\python.exe scripts\\demo_translate_execution_payload.py --lang ja
"""

from __future__ import annotations

import argparse
import asyncio
import json
import sys
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import MagicMock

BACKEND_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_ROOT / "src"))


def _load_llm_settings() -> SimpleNamespace:
    from dotenv import dotenv_values

    vals = dotenv_values(BACKEND_ROOT / ".env")

    def clean(value: str | None) -> str:
        return (value or "").strip().strip('"').strip("'")

    timeout_raw = clean(vals.get("LLM_REQUEST_TIMEOUT")) or "60"
    return SimpleNamespace(
        llm_proxy_url=clean(vals.get("LLM_PROXY_URL")),
        llm_proxy_api_key=clean(vals.get("LLM_PROXY_API_KEY")),
        llm_model_name=clean(vals.get("LLM_MODEL_NAME")),
        llm_request_timeout=int(timeout_raw),
    )


def _install_settings_stub() -> None:
    """Avoid Settings() failing on extra .env keys during this demo."""
    fake_settings = _load_llm_settings()
    mod = MagicMock()
    mod.settings = fake_settings
    sys.modules["app.core.config"] = mod


def _print_descriptions(title: str, payload: dict) -> None:
    from app.helpers.translation_helpers import collect_description_fields

    fields = collect_description_fields(payload)
    print(f"\n=== {title} ({len(fields)} fields) ===\n")
    for path, text in fields.items():
        print(f"{path}:")
        print(f"  {text}\n")


async def _main() -> int:
    # Avoid Windows cp1252 UnicodeEncodeError when printing Japanese/etc.
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")

    parser = argparse.ArgumentParser(description="Demo EXECUTION_PAYLOAD translation")
    parser.add_argument(
        "--lang",
        default="zh",
        help="Target language (default: zh). Use en to skip LLM.",
    )
    parser.add_argument(
        "--out",
        default=str(BACKEND_ROOT / "translation_output.json"),
        help="Where to write the translated payload JSON",
    )
    args = parser.parse_args()

    _install_settings_stub()

    # Import after stubbing settings
    from app.helpers.translation_helpers import (
        collect_description_fields,
        translate_execution_payload_descriptions,
    )
    from tests.test_translation_helpers import SAMPLE_PAYLOAD

    lang = args.lang
    print(f"Target language: {lang}")
    _print_descriptions("BEFORE (English)", SAMPLE_PAYLOAD)

    translated = await translate_execution_payload_descriptions(SAMPLE_PAYLOAD, lang)

    out_path = Path(args.out)
    out_path.write_text(
        json.dumps(translated, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    print(f"\nFull translated payload written to: {out_path}")

    _print_descriptions(f"AFTER ({lang})", translated)

    # Compact side-by-side for the first match
    before = collect_description_fields(SAMPLE_PAYLOAD)
    after = collect_description_fields(translated)
    print("\n=== Side-by-side (first step) ===\n")
    for key in (
        "matches[0].phase_description",
        "matches[0].sub_phase_description",
        "matches[0].step_description",
    ):
        print(f"{key}")
        print(f"  EN: {before.get(key, '')}")
        print(f"  {lang}: {after.get(key, '')}\n")

    # Also write a small readable summary next to the JSON
    summary_path = out_path.with_name("translation_output_summary.txt")
    lines = [f"Target language: {lang}", ""]
    for path, en_text in before.items():
        lines.append(path)
        lines.append(f"  EN: {en_text}")
        lines.append(f"  {lang}: {after.get(path, '')}")
        lines.append("")
    summary_path.write_text("\n".join(lines), encoding="utf-8")
    print(f"Readable summary written to: {summary_path}")

    return 0


if __name__ == "__main__":
    # Allow `from tests.test_translation_helpers import SAMPLE_PAYLOAD`
    sys.path.insert(0, str(BACKEND_ROOT))
    raise SystemExit(asyncio.run(_main()))
