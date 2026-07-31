"""
Execution-payload user-visible text translation helpers.

Uses LLMClient to translate user-facing title/name and description fields inside an
EXECUTION_PAYLOAD to the caller's desired language, while leaving IDs,
URLs, tool names, JSON structure, and other technical fields unchanged.

Fallback language is always English (``en``): empty / missing locale, English
locale, or LLM failure all return the original English description text.
"""

from __future__ import annotations

import copy
import json
import logging
import re
from typing import Any

logger = logging.getLogger(__name__)

# Fallback when language is missing, English, or translation fails.
DEFAULT_FALLBACK_LANGUAGE = "en"

# IH EXECUTION_PAYLOAD user-visible keys we translate (canonical + casing variants).
TRANSLATABLE_KEYS = frozenset(
    {
        "journey_title",
        "journeyTitle",
        "phase_description",
        "phaseDescription",
        "PhaseDescription",
        "phase",
        "phase_name",
        "phaseName",
        "PhaseName",
        "sub_phase_description",
        "subPhaseDescription",
        "SubPhaseDescription",
        "SubPhase",
        "subPhase",
        "sub_phase",
        "subphase_name",
        "subphaseName",
        "SubPhaseName",
        "step_description",
        "stepDescription",
        "step_name",
        "stepName",
        "Step Name",
        "StepName",
        "description",
        "Description",
        "journey_description",
        "journeyDescription",
        "title",
        "Title",
    }
)

TRANSLATION_SYSTEM_PROMPT = """You are a strict literal translator for Canvas journey execution payloads.

You will receive:
1. A target language (BCP-47 / ISO code, e.g. ja, de, fr, es, en-US, zh)
2. A JSON object mapping string paths to English user-visible texts

Translate EVERY value into the target language.

Keys being translated include journey / phase / sub-phase / step titles and
descriptions, e.g.:
- journey_title
- phase / phase_name
- sub_phase / subphase_name
- step_name
- phase_description
- sub_phase_description
- step_description

CRITICAL — key order (must follow):
- This payload is later used to build flow JSON. Structure and order must stay stable.
- Return keys (paths) in the EXACT same order as the input JSON object.
- Do NOT reorder, rename, add, or remove any keys/paths.
- Do NOT wrap values in nested objects or arrays — each path maps to one string only.

CRITICAL — fidelity (must follow):
- The translation MUST convey exactly the same content as the source text — nothing more, nothing less.
- Do NOT add extra words, phrases, explanations, examples, or clarifications that are not in the source.
- Do NOT omit, shorten, summarize, paraphrase loosely, or embellish.
- Do NOT change meaning, tone, scope, or intent.
- Preserve the same number of sentences and the same information units (lists of items stay the same items).
- Prefer a close, literal translation that remains grammatical in the target language over a freer rewrite.

Other rules:
- Translate only the provided title/name/description strings.
- Do NOT invent extra JSON fields or omit any input path.
- Do NOT translate or alter technical tokens that appear inside a description
  (URLs, IDs, file paths, code identifiers, agent/tool names in backticks).
  Keep those tokens exactly as written.
- Keep comparable punctuation (periods, commas, list separators) where the target language allows.
- If a value is already in the target language, return it unchanged.
- If a value is empty or whitespace-only, return it unchanged.

Output: Respond with a single raw JSON object — no markdown fences, no commentary.
The object MUST use the exact same keys (paths), in the exact same order as the input,
with translated string values only.
"""

_ENGLISH_LOCALES = frozenset({"en", "en-us", "en-gb", "eng", "english"})

# Primary language tags supported for translation.
SUPPORTED_LANGUAGES: frozenset[str] = frozenset({"en", "de", "fr", "pt", "cs", "hu", "zh", "it", "ja"})

# Human-readable display names for language codes (supported + common unsupported, for UI messages).
LANGUAGE_DISPLAY_NAMES: dict[str, str] = {
    "en": "English", "fr": "French", "de": "German", "it": "Italian",
    "ja": "Japanese", "pt": "Portuguese", "cs": "Czech", "hu": "Hungarian", "zh": "Chinese",
    "ar": "Arabic", "es": "Spanish", "ko": "Korean", "ru": "Russian",
    "nl": "Dutch", "pl": "Polish", "tr": "Turkish", "hi": "Hindi",
}


def _primary_tag(language: str) -> str:
    """Return the primary subtag of a BCP-47 code in lower-case (e.g. 'de-DE' → 'de')."""
    return language.split("-")[0].split("_")[0].casefold().strip()


def is_supported_language(language: str | None) -> bool:
    """True when *language* maps to a supported locale."""
    if not language:
        return False
    return _primary_tag(language) in SUPPORTED_LANGUAGES


def validate_language_code(language: str | None) -> str | None:
    """Validate that *language* is a supported locale code.

    Returns the value unchanged when valid or None.
    Raises ValueError with a descriptive message when unsupported so Pydantic
    field validators surface a clean 422 to API callers.
    """
    if language is None:
        return None
    if not is_supported_language(language):
        supported = ", ".join(sorted(SUPPORTED_LANGUAGES))
        raise ValueError(
            f"Unsupported language '{language}'. Supported languages are: {supported}."
        )
    return language


def resolve_language(language: str | None) -> str:
    """Normalize *language*; fall back to English when missing/blank."""
    normalized = (language or "").strip()
    return normalized if normalized else DEFAULT_FALLBACK_LANGUAGE


def parse_accept_language(accept_language: str | None) -> str | None:
    """Return the highest-priority language tag from an Accept-Language header.

    Follows RFC 7231 §5.3.5: the first tag (before any comma) is the most
    preferred.  Quality values and subtags beyond the primary tag are stripped
    so the result can be passed directly to :func:`resolve_language`.

    Returns ``None`` when the header is absent, empty, or unparseable so that
    callers can fall through to the next source in the preference chain.
    Returns ``None`` for unsupported languages so the caller falls back to English.
    """
    if not accept_language:
        return None
    first = accept_language.split(",")[0].split(";")[0].strip()
    if not first:
        return None
    return first if is_supported_language(first) else None


def is_english_language(language: str | None) -> bool:
    """True when *language* resolves to English (no translation needed)."""
    resolved = resolve_language(language)
    return resolved.casefold().replace("_", "-") in _ENGLISH_LOCALES


def _is_translatable_key(key: str) -> bool:
    """True for user-visible journey/phase/sub-phase/step text keys."""
    if not isinstance(key, str) or not key:
        return False
    if key in TRANSLATABLE_KEYS:
        return True
    # Accept future title/description keys that match IH naming style.
    normalized = key.replace("-", "").replace("_", "").casefold()
    return (
        normalized in {"description", "title"}
        or normalized.endswith("description")
        or normalized.endswith("title")
    )


def _split_structural_label(key: str, value: str) -> tuple[str, str]:
    """Split stable numbering prefixes from translatable label text.

    The flow builder parses English structural prefixes such as ``Phase 2:`` and
    ``Sub Phase 2.1:``. Keep those prefixes out of the LLM input and restore them
    after translation so phase/sub-phase numbering cannot be corrupted.
    """
    normalized = key.replace("-", "").replace("_", "").casefold()
    if normalized in {"phase", "phasename"}:
        pattern = r"^(\s*Phase\s*[:\s]*?\d+\s*[:\-]?\s*)(.*)$"
    elif normalized in {"subphase", "subphasename"}:
        pattern = (
            r"^(\s*Sub\s*Phase\s*[:\s]*?\d+"
            r"(?:\s*\.\s*\d+)?\s*[:\-]?\s*)(.*)$"
        )
    else:
        return "", value

    match = re.match(pattern, value, flags=re.IGNORECASE)
    if not match or not match.group(2).strip():
        return "", value
    return match.group(1), match.group(2)


def collect_description_fields(
    payload: Any,
    *,
    path: str = "",
) -> dict[str, str]:
    """Walk *payload* and collect non-empty translatable description strings.

    Walk order follows the payload's own key/list order so path order matches
    the EXECUTION_PAYLOAD (important for downstream flow JSON).

    Returns:
        Mapping of dotted/indexed path → description text, e.g.
        ``{"matches[0].step_description": "Gather context"}``.
    """
    found: dict[str, str] = {}

    if isinstance(payload, dict):
        for key, value in payload.items():
            child_path = f"{path}.{key}" if path else str(key)
            if _is_translatable_key(key) and isinstance(value, str) and value.strip():
                _, display_text = _split_structural_label(key, value)
                found[child_path] = display_text
            else:
                found.update(collect_description_fields(value, path=child_path))
    elif isinstance(payload, list):
        for index, item in enumerate(payload):
            child_path = f"{path}[{index}]"
            found.update(collect_description_fields(item, path=child_path))

    return found


_PATH_TOKEN_RE = re.compile(r"([^.\[\]]+)|\[(\d+)\]")


def _get_by_path(root: Any, path: str) -> Any:
    """Read a value using the path syntax produced by the collector."""
    cursor = root
    for match in _PATH_TOKEN_RE.finditer(path):
        key, index = match.group(1), match.group(2)
        token: str | int = int(index) if index is not None else str(key)
        try:
            cursor = cursor[token]
        except (KeyError, IndexError, TypeError):
            return None
    return cursor


def _set_by_path(root: Any, path: str, value: str) -> bool:
    """Set a value on *root* using a path from :func:`collect_description_fields`."""
    tokens: list[str | int] = []
    for match in _PATH_TOKEN_RE.finditer(path):
        key, index = match.group(1), match.group(2)
        if index is not None:
            tokens.append(int(index))
        elif key is not None:
            tokens.append(key)

    if not tokens:
        return False

    cursor: Any = root
    for token in tokens[:-1]:
        try:
            cursor = cursor[token]
        except (KeyError, IndexError, TypeError):
            return False

    last = tokens[-1]
    try:
        cursor[last] = value
        return True
    except (KeyError, IndexError, TypeError):
        return False


def apply_description_translations(
    payload: dict[str, Any],
    translations: dict[str, str],
) -> dict[str, Any]:
    """Return a deep copy of *payload* with description paths overwritten.

    Only string values are replaced in place — object/array key order and
    non-description fields are left unchanged for flow JSON stability.
    """
    result = copy.deepcopy(payload)
    for path, text in translations.items():
        if not isinstance(text, str):
            continue
        original = _get_by_path(result, path)
        key = path.rsplit(".", 1)[-1]
        prefix, _ = (
            _split_structural_label(key, original)
            if isinstance(original, str)
            else ("", "")
        )
        translated_text = f"{prefix}{text}" if prefix else text
        if not _set_by_path(result, path, translated_text):
            logger.warning(
                "apply_description_translations: could not apply path %r",
                path,
            )
    return result


def _strip_code_fences(text: str) -> str:
    stripped = text.strip()
    if stripped.startswith("```"):
        stripped = stripped.split("\n", 1)[-1]
    if stripped.endswith("```"):
        stripped = stripped.rsplit("\n", 1)[0]
    return stripped.strip()


def _parse_translation_response(
    raw: str | None,
    expected_paths: dict[str, str] | list[str] | set[str],
) -> dict[str, str] | None:
    """Parse LLM JSON into path → translated string. Returns None on failure.

    Output keys are always emitted in *expected_paths* order (payload walk order),
    even if the model reorders them.
    """
    if not raw or not raw.strip():
        return None

    try:
        parsed = json.loads(_strip_code_fences(raw))
    except json.JSONDecodeError:
        logger.warning(
            "translate_execution_payload_descriptions: LLM returned non-JSON"
        )
        return None

    if not isinstance(parsed, dict):
        logger.warning(
            "translate_execution_payload_descriptions: LLM JSON root is not an object"
        )
        return None

    if isinstance(expected_paths, dict):
        ordered_paths = list(expected_paths.keys())
        allowed = set(expected_paths.keys())
    elif isinstance(expected_paths, list):
        ordered_paths = list(expected_paths)
        allowed = set(expected_paths)
    else:
        ordered_paths = list(expected_paths)
        allowed = set(expected_paths)

    out: dict[str, str] = {}
    for path in ordered_paths:
        value = parsed.get(path)
        if isinstance(value, str):
            out[path] = value

    # Ignore unexpected keys from the model (do not adopt their order)
    extras = [k for k in parsed if k not in allowed]
    if extras:
        logger.debug(
            "translate_execution_payload_descriptions: ignoring %d unexpected path(s)",
            len(extras),
        )

    if not out:
        return None
    return out


def _get_llm_client():
    """Build an LLMClient (lazy import so unit tests need no Settings/.env)."""
    from app.core.llm_client import LLMClient

    return LLMClient()


async def translate_execution_payload_descriptions(
    execution_payload: dict[str, Any],
    language: str | None = None,
) -> dict[str, Any]:
    """Translate user-visible journey/phase/sub-phase/step text to *language*.

    Args:
        execution_payload: IH EXECUTION_PAYLOAD dict with ``matches`` containing
            ``phase_description``, ``sub_phase_description``, ``step_description``.
        language: Desired language code (e.g. ``ja``, ``de``, ``fr``, ``es``).
            ``None`` / empty / English → English fallback (original text kept).

    Returns:
        Deep-copied payload with titles/names/descriptions translated when possible.
        Object/array key order matches the input EXECUTION_PAYLOAD (required
        for flow JSON). Falls back to English (original) descriptions when:
        - language is missing, blank, or English
        - no description fields exist
        - the LLM call fails or returns unusable output
        - the model omits a path (that path keeps the English original)
    """
    if not isinstance(execution_payload, dict):
        raise TypeError("execution_payload must be a dict")

    target = resolve_language(language)

    if is_english_language(target):
        logger.info(
            "translate_execution_payload_descriptions: language=%r → English fallback",
            language,
        )
        return copy.deepcopy(execution_payload)

    visible_fields = collect_description_fields(execution_payload)
    if not visible_fields:
        logger.info(
            "translate_execution_payload_descriptions: no user-visible fields — "
            "English fallback"
        )
        return copy.deepcopy(execution_payload)

    logger.info(
        "translate_execution_payload_descriptions: translating %d user-visible field(s) to %s",
        len(visible_fields),
        target,
    )

    user_content = (
        f"Target language: {target}\n\n"
        "Translate each value strictly 1:1 into the target language.\n"
        "Same meaning only — do NOT add or remove any words/ideas.\n"
        "Keep keys (paths) in the EXACT same order as shown below "
        "(required for flow JSON built from this EXECUTION_PAYLOAD).\n"
        "Do NOT reorder, rename, add, or remove keys.\n\n"
        "User-visible fields to translate (JSON object: path → text):\n"
        "===================================================\n"
        f"{json.dumps(visible_fields, ensure_ascii=False, indent=2)}\n"
        "===================================================\n\n"
        "Respond with a JSON object using the EXACT same keys, in the EXACT "
        "same order, and strictly faithful translated string values (no extras)."
    )

    try:
        client = _get_llm_client()
        logger.debug(
            "translate_execution_payload_descriptions: calling LLM "
            "(model=%s, paths=%d, input_chars=%d)",
            client.model,
            len(visible_fields),
            len(user_content),
        )
        result = await client.complete(
            messages=[
                {"role": "system", "content": TRANSLATION_SYSTEM_PROMPT},
                {"role": "user", "content": user_content},
            ],
            extra_body={"temperature": 0},
        )
    except Exception as exc:
        logger.error(
            "translate_execution_payload_descriptions: LLM call failed — "
            "English fallback — %s",
            exc,
            exc_info=True,
        )
        return copy.deepcopy(execution_payload)

    # Preserve payload walk order even if the model reorders keys
    translations = _parse_translation_response(result, visible_fields)
    if not translations:
        logger.warning(
            "translate_execution_payload_descriptions: no usable translations — "
            "English fallback"
        )
        return copy.deepcopy(execution_payload)

    # English originals remain for any path the model skipped (payload order kept)
    merged = {
        path: translations.get(path, text)
        for path, text in visible_fields.items()
    }
    translated = apply_description_translations(execution_payload, merged)
    logger.info(
        "translate_execution_payload_descriptions: success — applied %d / %d to %s",
        len(translations),
        len(visible_fields),
        target,
    )
    return translated
