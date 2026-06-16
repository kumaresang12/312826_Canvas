"""Plain-text extraction for the file types Canvas allows uploading.

NeMo Guardrails only ever sees text. Document upload bytes have to be turned
into a short text sample before the doc rails can read them. This module is
the only place that deals with format-specific parsing.

Supported MIME types mirror :mod:`app.utils.file_validation`:

* ``application/pdf``        → :mod:`pypdf`
* ``application/vnd.openxmlformats-officedocument.wordprocessingml.document`` → :mod:`python-docx`
* ``application/vnd.openxmlformats-officedocument.spreadsheetml.sheet``       → :mod:`openpyxl`
* ``text/csv`` / ``text/plain`` → UTF-8 decode

Legacy OLE2 formats (``application/msword``, ``application/vnd.ms-excel``)
and any other unsupported type return :data:`SKIPPED` so the caller can
fail open with a ``skipped_no_text`` flag rather than rejecting the upload
on a parser limitation.
"""

from __future__ import annotations

import io
import logging
from dataclasses import dataclass
from typing import Final

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class ExtractResult:
    """Outcome of a single text-extraction attempt."""

    text: str
    """Extracted text, possibly empty."""

    parser: str
    """Identifier of the parser used, e.g. ``"pypdf"``. ``"none"`` if skipped."""

    truncated: bool
    """True if the original document had more text than ``max_chars`` allowed."""

    @property
    def is_empty(self) -> bool:
        return not self.text.strip()


# Sentinel returned when we cannot parse the document type at all (e.g. legacy
# .doc / .xls). Callers should still allow the upload but mark the artifact
# row so ops can audit.
SKIPPED: Final[ExtractResult] = ExtractResult(text="", parser="none", truncated=False)


_MIME_PDF = "application/pdf"
_MIME_DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
_MIME_XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
_MIME_CSV = "text/csv"
_MIME_TXT = "text/plain"


def extract_text(file_bytes: bytes, mime: str, max_chars: int = 6000) -> ExtractResult:
    """Extract a short text sample from ``file_bytes`` based on ``mime``.

    For documents longer than ``max_chars`` we sample three equal-sized slices
    from the head, middle, and tail and join them with markers. A header-only
    sample would miss embedded injections; sampling all three lets one short
    classifier prompt see signal from anywhere in the file.
    """
    try:
        full = _extract_full_text(file_bytes, mime)
    except Exception:
        logger.exception("guardrails extractor: parsing failed for mime=%s", mime)
        return SKIPPED

    if full is None:
        return SKIPPED

    if len(full) <= max_chars:
        return ExtractResult(text=full, parser=_parser_for(mime), truncated=False)

    slice_size = max_chars // 3
    head = full[:slice_size]
    mid_start = max(slice_size, (len(full) - slice_size) // 2)
    mid = full[mid_start : mid_start + slice_size]
    tail = full[-slice_size:]
    sampled = f"{head}\n[...]\n{mid}\n[...]\n{tail}"
    return ExtractResult(text=sampled, parser=_parser_for(mime), truncated=True)


def _parser_for(mime: str) -> str:
    return {
        _MIME_PDF: "pypdf",
        _MIME_DOCX: "python-docx",
        _MIME_XLSX: "openpyxl",
        _MIME_CSV: "utf-8",
        _MIME_TXT: "utf-8",
    }.get(mime, "none")


def _extract_full_text(file_bytes: bytes, mime: str) -> str | None:
    if mime == _MIME_PDF:
        return _extract_pdf(file_bytes)
    if mime == _MIME_DOCX:
        return _extract_docx(file_bytes)
    if mime == _MIME_XLSX:
        return _extract_xlsx(file_bytes)
    if mime in (_MIME_CSV, _MIME_TXT):
        return _extract_plain(file_bytes)
    return None


def _extract_pdf(file_bytes: bytes) -> str:
    # Imported lazily so a missing optional dep does not break app startup.
    from pypdf import PdfReader

    reader = PdfReader(io.BytesIO(file_bytes))
    return "\n".join((page.extract_text() or "") for page in reader.pages)


def _extract_docx(file_bytes: bytes) -> str:
    from docx import Document  # python-docx

    doc = Document(io.BytesIO(file_bytes))
    return "\n".join(p.text for p in doc.paragraphs if p.text)


def _extract_xlsx(file_bytes: bytes) -> str:
    from openpyxl import load_workbook

    wb = load_workbook(io.BytesIO(file_bytes), read_only=True, data_only=True)
    parts: list[str] = []
    for sheet in wb.worksheets:
        parts.append(f"# {sheet.title}")
        for row in sheet.iter_rows(values_only=True):
            cells = [str(v) for v in row if v is not None]
            if cells:
                parts.append(",".join(cells))
    return "\n".join(parts)


def _extract_plain(file_bytes: bytes) -> str:
    return file_bytes.decode("utf-8", errors="replace")
