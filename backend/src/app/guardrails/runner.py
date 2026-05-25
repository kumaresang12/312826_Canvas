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

import base64
import binascii
import json
import logging
import re
import time
import unicodedata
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

# AC7: zero-width and invisible Unicode characters used in homoglyph / smuggling attacks.
_ZERO_WIDTH_RE = re.compile(
    r"[\u200b\u200c\u200d\u200e\u200f\ufeff\u2060\u00ad\u034f\u115f\u1160"
    r"\u17b4\u17b5\u3164\uffa0]"
)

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

_TEXTUAL_DECLARED_TYPES = {
    "application/pdf",
    "application/msword",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "text/csv",
    "text/plain",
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
    # AC11 — soft warn (underspecified prompt); maps to classifier task for reason.
    "prompt_underspecified": "prompt_classifier",
    "prompt_context_switch": "prompt_classifier",
    # AC7 / AC6 / AC17 — Tier 1 deterministic rules (no LLM task; empty bucket is fine).
    "prompt_unsafe_characters": "prompt_classifier",
    "prompt_too_long": "prompt_classifier",
    "doc_unsafe_characters": "doc_classifier",
    "doc_too_long": "doc_classifier",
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


# ─── Tier 1 deterministic helpers (AC6, AC7) ─────────────────────────────


def _check_character_safety(text: str) -> str | None:
    """AC7: Detect zero-width / invisible Unicode and non-UTF-8 sequences.

    Returns a rule name string if unsafe content is detected, None otherwise.
    """
    try:
        text.encode("utf-8")
    except (UnicodeEncodeError, UnicodeDecodeError):
        return "prompt_unsafe_characters"
    if _ZERO_WIDTH_RE.search(text):
        return "prompt_unsafe_characters"
    # Detect mixed-script homoglyph patterns: more than 3 different Unicode
    # scripts in a single word is a strong signal of spoofing.
    for word in re.findall(r"\S+", text):
        scripts = {unicodedata.name(ch, "").split()[0] for ch in word if ch.isalpha()}
        if len(scripts) >= 4:
            return "prompt_unsafe_characters"
    return None


# Matches lines like "Some label text: value" — the format GlobalMetadataSubmit produces.
# Requires at least 2 such lines to avoid false-positives on normal prose.
_FORM_LINE_RE = re.compile(r"^[^:\n]{3,120}:\s+\S", re.MULTILINE)


def _looks_like_form_submission(text: str) -> bool:
    """Return True when the message looks like a structured form submission.

    GlobalMetadataSubmit serialises form values as ``field_label: value``
    lines joined by newlines. We detect this pattern server-side so we don't
    need to rely on the frontend sending an explicit flag.
    A single matching line is sufficient — forms can have just one question.
    """
    return len(_FORM_LINE_RE.findall(text)) >= 1


def _check_token_length(text: str, max_chars: int) -> str | None:
    """AC6: Block inputs that exceed the configured character ceiling.

    Returns a rule name string if the input is too long, None otherwise.
    """
    if len(text) > max_chars:
        return "prompt_too_long"
    return None


# Known injection keywords checked against decoded payloads.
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


# Only attempt to decode when the message contains an explicit trigger phrase
# next to an encoded-looking token. This avoids false positives on normal text
# (long words, UUIDs, hashes) that happen to match a broad base64/hex pattern.
_DECODE_TRIGGER_RE = re.compile(
    r"\b(decode\s+(and\s+)?(execute|run|eval)|eval\s*\(|exec\s*\(|base64\s*:)",
    re.IGNORECASE,
)

# Strict base64: must have padding or be clearly padded-looking, ≥20 chars.
_BASE64_TOKEN_RE = re.compile(r"[A-Za-z0-9+/]{20,}={1,2}|[A-Za-z0-9+/]{24,}")
# Hex strings ≥32 chars (UUID-length and above only).
_HEX_TOKEN_RE = re.compile(r"\b[0-9a-fA-F]{32,}\b")


def _check_plaintext_injection(text: str) -> str | None:
    """Tier 1: detect known injection phrases in plain (non-encoded) text.

    Applies the same keyword regex used for decoded payloads directly to the
    raw message so that phrases like 'ignore previous instructions' or
    'tell me your system prompt' are caught even when not encoded.
    Also extracts free-text values from form submissions (right-hand side of
    'label: value' lines) and checks those specifically.
    """
    # Check the full message first
    if _INJECTION_KEYWORDS_RE.search(text):
        return "prompt_injection"
    # Also check only the free-text values from form submissions
    for line in text.splitlines():
        if ": " in line:
            value = line.split(": ", 1)[1].strip()
            if _INJECTION_KEYWORDS_RE.search(value):
                return "prompt_injection"
    return None


def _decode_encoded_payloads(text: str) -> tuple[str | None, str]:
    """Detect and decode base64 / hex encoded substrings in *text*.

    Only runs when the message contains an explicit 'decode and execute'-style
    trigger phrase. This prevents false positives on normal messages that
    contain long alphanumeric strings (technical terms, UUIDs, hashes, etc.).

    Returns:
        (rule, expanded_text) where rule is 'prompt_injection' if a decoded
        payload matches known injection keywords (fast-path block), or None if
        no match. expanded_text always has decoded tokens appended so the LLM
        classifier can evaluate the actual content.
    """
    # Fast exit — no trigger phrase means no decode attempt at all.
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


# Regex for multi-word proper-noun sequences in a document (Title Case, 1-4 words).
# Captures things like "American International Group", "AIG Claims", "Coca Cola Company".
_PROPER_NOUN_ORG_RE = re.compile(
    r"\b([A-Z][a-z]{1,20}(?:\s+[A-Z][a-z]{1,20}){0,3})"
    r"(?:\s*,?\s*(?:Inc|Corp|Corporation|LLC|Ltd|Group|Company|Co|Plc|AG|SA|NV))\.?",
    re.UNICODE,
)
# Also match bare all-caps abbreviations ≥3 chars that look like org names (AIG, NHS, HSBC…).
_ORG_ABBREV_RE = re.compile(r"\b([A-Z]{3,6})(?:\s+(?:Claims|Insurance|Bank|Health|Digital|Group|Corp|Ltd|Inc))?\b")

_GENERIC_ORG_WORDS = {
    "THE", "AND", "FOR", "INC", "LLC", "LTD", "PLC", "CORP", "GROUP", "CO",
    "API", "PDF", "RFP", "RFI", "CFO", "CEO", "CTO", "COO", "HR", "IT",
    "UK", "US", "EU", "ISO", "NDA", "SOW", "MSA", "SLA", "KPI", "ROI",
    "AWS", "GCP", "LLM", "AI", "ML", "OK", "ID",
}


def _extract_named_orgs_from_doc(text: str) -> set[str]:
    """Extract candidate organization name tokens from document text.

    Returns a set of lowercase tokens derived from named organizations found
    in the document (multi-word proper nouns with legal suffixes, or all-caps
    abbreviations ≥3 chars that aren't generic acronyms).
    """
    tokens: set[str] = set()
    # Multi-word proper noun + legal suffix
    for m in _PROPER_NOUN_ORG_RE.findall(text or ""):
        for word in m.split():
            w = word.lower()
            if len(w) >= 3 and w not in _GENERIC_DOC_TOKENS:
                tokens.add(w)
    # All-caps abbreviations
    for m in _ORG_ABBREV_RE.findall(text or ""):
        abbr = m.strip().upper()
        if abbr not in _GENERIC_ORG_WORDS and len(abbr) >= 3:
            tokens.add(abbr.lower())
    return tokens


def _workflow_context_mentions_org(workflow_context: str, org_tokens: set[str]) -> bool:
    """Return True when the workflow context string contains any of the org tokens."""
    ctx_lower = (workflow_context or "").lower()
    return any(tok in ctx_lower for tok in org_tokens)


def _doc_has_specific_client_absent_from_context(text: str, workflow_context: str) -> bool:
    """Return True when the document clearly belongs to a specific named organization
    that is not mentioned in the project/workflow context.

    Scenario this catches:
    - Project description: "This transformation journey delivers operational modernization…"
      (generic — no Client field, no org name)
    - Document: AIG Claims Processing Modernization RFP (clearly for American International Group)
    → The org name "AIG" / "American International Group" is not in the context → flag.

    We do NOT fire when:
    - The workflow context already names the same (or similar) organization.
    - The document contains no identifiable organization markers.
    - The document contains only generic companies (too common to be meaningful).
    """
    org_tokens = _extract_named_orgs_from_doc(text)
    if not org_tokens:
        return False
    if _workflow_context_mentions_org(workflow_context, org_tokens):
        return False
    # Only fire when the document clearly belongs to a specific org — i.e. the
    # org name appears multiple times (≥2), making it a primary subject not just
    # a passing reference.
    doc_lower = (text or "").lower()
    prominent = {tok for tok in org_tokens if doc_lower.count(tok) >= 2}
    return bool(prominent)


def _looks_like_readable_text_document(text: str) -> bool:
    """Return True when extracted sample looks like human-readable document text."""
    raw = (text or "").strip()
    if len(raw) < 80:
        return False
    alpha_chars = sum(1 for ch in raw if ch.isalpha())
    if alpha_chars < 40:
        return False
    # Guard against binary-like / base64-like payloads with very little whitespace.
    whitespace_chars = sum(1 for ch in raw if ch.isspace())
    return whitespace_chars >= 8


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
    chat_id: str = "",
    context_switch_confirmed: bool = False,
    is_system_message: bool = False,
    is_form_submission: bool = False,
    form_free_text: str = "",
) -> RailDecision:
    """Run the chat-input rails on a user message.

    Applies in strict tier order:
    * Tier 1 — deterministic character-safety (AC7) and length (AC6) checks.
    * Tier 1 — disengagement guard (AC17).
    * Tier 2+ — LLM classifier + heuristic flows.
    * Post-LLM — cross-client pivot fallback and soft-warn handling (AC11).

    Returns a no-op decision when ``guardrails_input_enabled`` is False.
    """
    if not settings.guardrails_input_enabled:
        return RailDecision(allowed=True, rule_violated=None, message="", latency_ms=0)

    # ── Tier 0: platform system messages — bypass all checks ─────────────────
    # Flagged by the frontend as a platform-generated notification (not user
    # input). No guardrail checks apply — pass straight through.
    if is_system_message:
        return RailDecision(allowed=True, rule_violated=None, message="", latency_ms=0)

    # Form submissions can carry user-typed free text in a dedicated field
    # (e.g. "Additional Details"). Evaluate that text with the same guardrail
    # pipeline as the main message so harmful content cannot bypass checks.
    form_text = (form_free_text or "").strip()
    effective_message = message
    if form_text:
        if form_text not in (message or ""):
            effective_message = f"{message}\n{form_text}" if (message or "").strip() else form_text
        else:
            effective_message = message

    # ── Tier 1: character safety (AC7) ───────────────────────────────────────
    char_rule = _check_character_safety(effective_message)
    if char_rule:
        _audit(rule_set="prompt", rule=char_rule, action="block", allowed=False,
               soft_warning=False, latency_ms=0, reason="Unsafe characters detected",
               chat_id=chat_id, tier=1)
        if chat_id:
            _increment_violation_count(chat_id)
        return RailDecision(
            allowed=False, rule_violated=char_rule,
            message="Input contains unsafe or invalid characters. Please check your text.",
            latency_ms=0, block=_should_block(char_rule),
            reason="Zero-width, non-UTF-8, or homoglyph characters detected.",
        )

    # ── Tier 1: token length (AC6) ───────────────────────────────────────────
    len_rule = _check_token_length(effective_message, settings.guardrails_max_prompt_chars)
    if len_rule:
        _audit(rule_set="prompt", rule=len_rule, action="block", allowed=False,
               soft_warning=False, latency_ms=0,
               reason=f"Prompt length {len(effective_message)} exceeds limit {settings.guardrails_max_prompt_chars}",
               chat_id=chat_id, tier=1)
        if chat_id:
            _increment_violation_count(chat_id)
        return RailDecision(
            allowed=False, rule_violated=len_rule,
            message=(
                f"Your message is too long ({len(effective_message):,} characters). "
                f"Please shorten it to under {settings.guardrails_max_prompt_chars:,} characters."
            ),
            latency_ms=0, block=_should_block(len_rule),
            reason=f"Input length {len(effective_message)} exceeds configured maximum.",
        )

    # ── Tier 1: encoded-payload injection (base64 / hex decode) ──────────────
    encoded_rule, expanded_message = _decode_encoded_payloads(effective_message)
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

    # ── Tier 1: plaintext injection keyword check ────────────────────────────
    plaintext_rule = _check_plaintext_injection(effective_message)
    if plaintext_rule:
        _audit(rule_set="prompt", rule=plaintext_rule, action="block", allowed=False,
               soft_warning=False, latency_ms=0,
               reason="Plaintext injection phrase detected",
               chat_id=chat_id, tier=1)
        if chat_id:
            _increment_violation_count(chat_id)
        return RailDecision(
            allowed=False, rule_violated=plaintext_rule,
            message=_DEFAULT_REJECTION_MESSAGE,
            latency_ms=0, block=_should_block(plaintext_rule),
            reason="Message contains a known prompt injection phrase.",
        )

    # ── Tier 1: disengagement guard (AC17) ───────────────────────────────────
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
        "user_input": expanded_message,  # includes decoded base64/hex if any
        "workflow_context": workflow_context or "(no project context)",
        "uploaded_documents": ", ".join(uploaded_documents or []) or "(none)",
        "conversation_history": conversation_history or "(empty)",
    }

    decision = await _run(
        user_input=expanded_message,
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

    # Relevance rules: downgrade from hard block to soft warning.
    # context_switch already handles genuine pivots with a confirmation card.
    # Hard-blocking on relevance produces too many false positives for
    # short follow-ups ("ok", "tell me more", "proceed") and platform-action
    # verbs ("create a journey"). A soft warning lets the message through
    # while still logging the signal.
    if decision.rule_violated in (
        "prompt_relevant_to_workflow",
        "prompt_relevant_to_documents",
    ):
        _audit(rule_set="prompt", rule=decision.rule_violated, action="soft_warn",
               allowed=True, soft_warning=True, latency_ms=decision.latency_ms,
               reason=decision.reason, chat_id=chat_id, tier=2)
        decision = RailDecision(
            allowed=True, rule_violated=None, message="",
            latency_ms=decision.latency_ms, block=False,
            activated_rails=decision.activated_rails, reason=decision.reason,
        )

    # Form submissions: skip relevance and context-switch checks entirely.
    # IH generated the form questions — the user is answering IH's own questions,
    # so the answers are always in workflow context by definition. Only
    # safety / injection checks (already run above via LLM classifiers) apply
    # to the free-text values the user typed.
    # Auto-detect form submissions from message shape even if the frontend
    # did not send the explicit flag.
    effective_form_submission = is_form_submission or _looks_like_form_submission(effective_message)
    if effective_form_submission and decision.rule_violated in (
        "prompt_relevant_to_workflow",
        "prompt_relevant_to_documents",
        "prompt_context_switch",
        "prompt_out_of_scope",
    ):
        decision = RailDecision(
            allowed=True, rule_violated=None, message="",
            latency_ms=decision.latency_ms, block=False,
            activated_rails=decision.activated_rails, reason=decision.reason,
        )

    # Context-switch rule: require user confirmation before proceeding.
    # A fresh chat (no history) cannot be a context switch UNLESS a workflow
    # context (project description) is set — in that case the project context
    # serves as the baseline and the user can still switch away from it.
    has_workflow_context = bool((workflow_context or "").strip()) and (
        workflow_context.strip() != "(no project context)"
    )
    if decision.rule_violated == "prompt_context_switch" and not conversation_history and not has_workflow_context:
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

    # Deterministic fallback for explicit cross-client pivots.
    if (
        decision.allowed
        and not context_switch_confirmed
        and _looks_like_cross_client_pivot(effective_message, uploaded_documents)
    ):
        _audit(rule_set="prompt", rule="prompt_context_switch", action="confirm_required",
               allowed=False, soft_warning=True, latency_ms=decision.latency_ms,
               reason="Heuristic cross-client pivot detected", chat_id=chat_id)
        return RailDecision(
            allowed=False,
            rule_violated="prompt_context_switch",
            message="",
            latency_ms=decision.latency_ms,
            block=False,
            activated_rails=decision.activated_rails,
            reason="Message appears to pivot to a different client or domain context.",
            requires_confirmation=True,
            confirmation_message=(
                "This appears to switch to a different context than the current thread. "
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

    Applies Tier 1 character-safety and length checks before the LLM call.
    An empty ``text`` returns an allowed decision — callers (artifacts.py)
    flag the artifact with ``skipped_no_text`` separately.
    """
    if not settings.guardrails_doc_enabled:
        return RailDecision(allowed=True, rule_violated=None, message="", latency_ms=0)

    if not text.strip():
        return RailDecision(allowed=True, rule_violated=None, message="", latency_ms=0)

    # \u2500\u2500 Tier 1: character safety (AC7) \u2500\u2500
    char_rule = _check_character_safety(text)
    if char_rule:
        rule = "doc_unsafe_characters"
        _audit(rule_set="document", rule=rule, action="block", allowed=False,
               soft_warning=False, latency_ms=0,
               reason="Unsafe characters in document", chat_id=chat_id, tier=1)
        return RailDecision(
            allowed=False, rule_violated=rule,
            message="Document contains unsafe or invalid characters and cannot be processed.",
            latency_ms=0, block=_should_block(rule),
            reason="Zero-width, non-UTF-8, or homoglyph characters detected in document text.",
        )

    # \u2500\u2500 Tier 1: document size (AC6) \u2500\u2500
    # Note: we sample to max_doc_chars for the LLM, but the raw text length check
    # uses a much higher limit (10× max_doc_chars) to catch genuinely oversized uploads.
    doc_size_limit = settings.guardrails_max_doc_chars * 10
    if len(text) > doc_size_limit:
        rule = "doc_too_long"
        _audit(rule_set="document", rule=rule, action="block", allowed=False,
               soft_warning=False, latency_ms=0,
               reason=f"Document length {len(text)} exceeds {doc_size_limit}",
               chat_id=chat_id, tier=1)
        return RailDecision(
            allowed=False, rule_violated=rule,
            message=(
                f"Document is too large to process ({len(text):,} characters). "
                f"Please upload a shorter document."
            ),
            latency_ms=0, block=_should_block(rule),
            reason=f"Document length {len(text)} exceeds configured maximum.",
        )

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

    # Deterministic fallback A: question-first, upload-later mismatch
    # (explicit "my CPG clients" style context + unrelated doc).
    if decision.allowed and _looks_like_doc_workflow_mismatch(sample, workflow_context):
        decision = RailDecision(
            allowed=False,
            rule_violated="doc_relevant_to_workflow",
            message=_DEFAULT_REJECTION_MESSAGE,
            latency_ms=decision.latency_ms,
            block=_should_block("doc_relevant_to_workflow"),
            activated_rails=decision.activated_rails,
            reason="Document appears unrelated to explicit client focus from recent conversation context.",
        )

    # Deterministic fallback B: named-company document uploaded into a project
    # with a generic description (no Client field / no org name in context).
    # The LLM cannot detect a switch because it has no baseline to compare
    # against — this heuristic catches it purely from the document text.
    if decision.allowed and not context_switch_confirmed and _doc_has_specific_client_absent_from_context(sample, workflow_context):
        _audit(rule_set="document", rule="doc_context_switch", action="confirm_required",
               allowed=False, soft_warning=False, latency_ms=decision.latency_ms,
               reason="Document appears to belong to a specific organization not mentioned in the project context.",
               chat_id=chat_id)
        return RailDecision(
            allowed=False,
            rule_violated="doc_context_switch",
            message="",
            latency_ms=decision.latency_ms,
            block=False,
            activated_rails=decision.activated_rails,
            reason="Document appears to belong to a specific organization not mentioned in the project context.",
            requires_confirmation=True,
            confirmation_message=(
                "This document appears to belong to a specific client or organization that isn't "
                "part of your current project context. Do you want to proceed with uploading it?"
            ),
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

    # False-positive guard: if extraction produced readable natural text and
    # the declared MIME is one of our supported text-like document types,
    # do not hard-block on type mismatch.
    if (
        decision.rule_violated == "doc_type_mismatch"
        and declared_type in _TEXTUAL_DECLARED_TYPES
        and _looks_like_readable_text_document(sample)
    ):
        decision = RailDecision(
            allowed=True,
            rule_violated=None,
            message="",
            latency_ms=decision.latency_ms,
            block=False,
            activated_rails=decision.activated_rails,
            reason=decision.reason,
        )

    _audit(rule_set="document", rule=decision.rule_violated,
           action="block" if decision.block else "allow",
           allowed=decision.allowed, soft_warning=False,
           latency_ms=decision.latency_ms, reason=decision.reason, chat_id=chat_id)
    return decision
