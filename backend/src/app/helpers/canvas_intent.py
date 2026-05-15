"""Detect tabular intent in assistant content and split it into MCP UI.

When the agent emits a content event containing a markdown table, this
helper extracts the table into a structured form (columns + rows) so the
streaming layer can:

  * forward a short narration to the chat panel (the lead-in),
  * paint the table on the AMS canvas (or render as a structured table
    inline in chat for non-AMS flows),
  * suggest follow-up prompts as quickActions in chat.

Deterministic only — no LLM. Covers the most common shape the agent emits
today (a single markdown table inside a content event). Misses non-markdown
"tabular intent" like numbered lists; an LLM fallback can be added later.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any

# Cheap structure markers used to decide if a content event is worth
# sending to the LLM classifier. Avoids paying for an LLM call on every
# plain prose response.
_STRUCTURE_HINTS: tuple[re.Pattern, ...] = (
    re.compile(r"^\s*\|.*\|\s*$", re.MULTILINE),       # markdown table row
    re.compile(r"\*\*[^*]{1,40}\*\*\s*[:|—-]"),         # **Key:** value / **Title** —
    re.compile(r"^\s*\d+\.\s+\*\*", re.MULTILINE),     # 1. **Bold item**
    re.compile(r"^#{1,3}\s+", re.MULTILINE),            # markdown header
)


def has_structure_markers(text: str) -> bool:
    """Return True when ``text`` shows any sign of structured content.

    Cheap pre-filter used by the BFF content interceptor: when False, we
    skip the LLM classifier entirely and let the assistant content flow
    through as plain markdown. False positives are cheap (one extra LLM
    call); false negatives miss the canvas-render opportunity but never
    break correctness.
    """
    if not text or len(text) < 40:
        return False
    return any(p.search(text) for p in _STRUCTURE_HINTS)


_TABLE_LINE = re.compile(r"^\s*\|.*\|\s*$")
# Separator: | --- | --- | (also accept :---, ---: alignment hints)
_SEPARATOR_LINE = re.compile(r"^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$")
_MD_BOLD = re.compile(r"\*\*([^*]+)\*\*")
_MD_ITALIC = re.compile(r"(?<!\*)\*([^*]+)\*(?!\*)")
_NON_WORD = re.compile(r"\W+")

# Heuristic tone hints, applied case-insensitively. Order matters only for
# overlapping substrings; the first match wins per tone bucket.
_TONE_HINTS: dict[str, tuple[str, ...]] = {
    "danger": (
        "critical", "1 - critical", "p1", "blocker",
        "down", "failed", "error", "outage",
    ),
    "warning": (
        "in progress", "high", "2 - high", "p2",
        "on hold", "pending", "open", "in_progress",
    ),
    "info": (
        "new", "low", "3 - moderate", "moderate", "info",
    ),
    "success": (
        "resolved", "closed", "completed", "done", "success", "ok",
    ),
}


@dataclass
class TableSplit:
    before: str
    after: str
    columns: list[dict[str, str]]
    rows: list[dict[str, Any]]


def _strip_md(s: str) -> str:
    s = _MD_BOLD.sub(r"\1", s)
    s = _MD_ITALIC.sub(r"\1", s)
    return s.strip()


def _slug(s: str) -> str:
    slug = _NON_WORD.sub("_", s.strip().lower()).strip("_")
    return slug


def _split_cells(line: str) -> list[str]:
    stripped = line.strip()
    if stripped.startswith("|"):
        stripped = stripped[1:]
    if stripped.endswith("|"):
        stripped = stripped[:-1]
    return [_strip_md(c) for c in stripped.split("|")]


_MAX_CHIP_LEN = 30


def infer_tone(value: str) -> str | None:
    """Suggest a chip tone for short, categorical-looking values only.

    Skip chip inference for long free-form text so a sentence like
    "Employee payroll application server is down." doesn't get tagged
    danger just because it contains the word "down".
    """
    v = value.strip().lower()
    if not v or len(v) > _MAX_CHIP_LEN:
        return None
    # Word-boundary match so "down" doesn't fire on "downstream".
    for tone, hints in _TONE_HINTS.items():
        for hint in hints:
            if re.search(rf"\b{re.escape(hint)}\b", v):
                return tone
    return None


def split_markdown_table(text: str) -> TableSplit | None:
    """Find a markdown table in ``text`` and split into (before, table, after).

    Returns None when no parseable table is found. Recognizes the standard
    GitHub-flavored shape: header row, separator row, then data rows.
    """
    if not text or "|" not in text:
        return None

    lines = text.splitlines()
    n = len(lines)
    i = 0
    while i < n - 1:
        if _TABLE_LINE.match(lines[i]) and _SEPARATOR_LINE.match(lines[i + 1]):
            header_cells = _split_cells(lines[i])
            if not header_cells or all(not h for h in header_cells):
                i += 1
                continue

            j = i + 2
            data_rows_raw: list[list[str]] = []
            while j < n and _TABLE_LINE.match(lines[j]):
                cells = _split_cells(lines[j])
                # Normalize row length to header length.
                if len(cells) < len(header_cells):
                    cells = cells + [""] * (len(header_cells) - len(cells))
                else:
                    cells = cells[: len(header_cells)]
                data_rows_raw.append(cells)
                j += 1

            if not data_rows_raw:
                # Header + separator with no body — skip this candidate.
                i = j
                continue

            # Build column metadata with stable, unique keys.
            columns: list[dict[str, str]] = []
            seen_keys: dict[str, int] = {}
            for idx, header in enumerate(header_cells):
                key = _slug(header) or f"col{idx}"
                count = seen_keys.get(key, 0)
                if count:
                    key = f"{key}_{count + 1}"
                seen_keys[_slug(header) or f"col{idx}"] = count + 1
                columns.append({"key": key, "label": header})

            rows: list[dict[str, Any]] = []
            for raw_row in data_rows_raw:
                row_obj: dict[str, Any] = {}
                for col, val in zip(columns, raw_row):
                    tone = infer_tone(val)
                    if tone:
                        row_obj[col["key"]] = {"kind": "chip", "text": val, "tone": tone}
                    else:
                        row_obj[col["key"]] = val
                rows.append(row_obj)

            before = "\n".join(lines[:i]).strip()
            after = "\n".join(lines[j:]).strip()
            return TableSplit(before=before, after=after, columns=columns, rows=rows)
        i += 1
    return None


_ID_LABEL_HINTS = ("incident", "ticket", "id", "key", "name", "number", "ref")
_ID_VALUE_PATTERN = re.compile(r"^[A-Z]{2,}[0-9]{3,}$")  # e.g. INC0000055


def _pick_primary_column(table: TableSplit) -> dict[str, str]:
    """Choose the column whose values are most useful as prompt identifiers.

    Preference order:
      1. A column whose label hints at an identifier (incident/ticket/id/...).
      2. A column whose values look like IDs (e.g. ``INC0000055``).
      3. The first non-numeric column.
      4. Fallback to the first column.
    """
    if not table.columns:
        return {}

    cols_by_label = {c["key"]: c for c in table.columns}

    # 1) label-based
    for col in table.columns:
        label_lower = col.get("label", "").lower()
        if any(h in label_lower for h in _ID_LABEL_HINTS) and label_lower not in ("number",):
            return col
        if label_lower == "number":  # ambiguous; prefer later passes
            continue

    # 2) value-pattern-based
    for col in table.columns:
        hits = 0
        for row in table.rows[:5]:
            cell = row.get(col["key"])
            text = cell.get("text") if isinstance(cell, dict) else cell
            if isinstance(text, str) and _ID_VALUE_PATTERN.match(text.strip()):
                hits += 1
        if hits >= 2:
            return col

    # 3) first non-purely-numeric column
    for col in table.columns:
        any_non_numeric = False
        for row in table.rows[:5]:
            cell = row.get(col["key"])
            text = cell.get("text") if isinstance(cell, dict) else cell
            if isinstance(text, str) and text.strip() and not text.strip().isdigit():
                any_non_numeric = True
                break
        if any_non_numeric:
            return col

    # 4) fallback
    return cols_by_label.get(table.columns[0]["key"], table.columns[0])


def derive_quick_actions(
    table: TableSplit,
    *,
    max_items: int = 5,
) -> list[dict[str, str]]:
    """Build quickActions items from the most identifier-like column.

    Emits ``{label, prompt}`` pairs for the first ``max_items`` rows. The
    primary column is picked heuristically (see :func:`_pick_primary_column`).
    Generic across usecases — the agent prompt can refine wording if it
    wants explicit verbs.
    """
    items: list[dict[str, str]] = []
    if not table.rows or not table.columns:
        return items
    primary = _pick_primary_column(table)
    primary_key = primary.get("key") if primary else table.columns[0]["key"]
    for row in table.rows[:max_items]:
        cell = row.get(primary_key)
        if isinstance(cell, dict):
            text = str(cell.get("text") or "").strip()
        else:
            text = str(cell or "").strip()
        if not text:
            continue
        items.append({"label": text, "prompt": text})
    return items
