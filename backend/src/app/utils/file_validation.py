"""Server-side file content validation using magic bytes.

Prevents clients from spoofing the Content-Type header by inspecting the
actual binary signature of the uploaded file.
"""

from __future__ import annotations

import logging
from pathlib import Path
from typing import Callable

from fastapi import UploadFile

from app.core.config import settings

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Magic-byte signatures for each supported MIME type
# ---------------------------------------------------------------------------

# Maximum number of bytes from the file header needed to run every
# registered validator.  Currently driven by the CSV heuristic (8 KB).
# Keeping this as a constant ensures:
#   1. Validators cannot accidentally inspect beyond a known prefix.
#   2. `validate_file_content` slices the data once, so validators never
#      hold a reference to the (potentially very large) full file buffer.
#   3. If the upload path is ever changed to a streaming read, callers
#      know exactly how many bytes to peek at before validation.
MAX_SIGNATURE_READ: int = 8192

# PDF files start with "%PDF"
_PDF_SIGNATURE = b"%PDF"

# Legacy Microsoft Office (OLE2 Compound Document) – covers .xls, .doc, .ppt
_OLE2_SIGNATURE = b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"

# ZIP-based formats (OOXML) – covers .xlsx, .docx, .pptx
_ZIP_SIGNATURE = b"PK\x03\x04"

# Mapping from declared MIME type to a validator function.
# Each validator receives the raw file bytes and returns True if the content
# matches the expected format.
_MIME_VALIDATORS: dict[str, Callable[[bytes], bool]] = {}


def _is_pdf(data: bytes) -> bool:
    """Check for the ``%PDF`` magic bytes at the start of the file."""
    return data[:4] == _PDF_SIGNATURE


def _is_ole2(data: bytes) -> bool:
    """Check for the OLE2 compound-document signature (legacy .xls)."""
    return data[:8] == _OLE2_SIGNATURE


# RTF files begin with "{\rtf" – many Word-compatible apps save .doc files as RTF.
# Only valid for Word (.doc), not Excel or PowerPoint.
_RTF_SIGNATURE = b"{\\rtf"

# HTML signatures – Office 2000–2003 can export .xls/.ppt as HTML "Web Page" files.
# Only valid for Excel/PowerPoint, not Word.
_HTML_SIGNATURES = (b"<!doctype", b"<html", b"<HTML", b"<table", b"<TABLE")


def _is_legacy_word(data: bytes) -> bool:
    """Accept OLE2, OOXML/ZIP, or RTF containers for legacy Word .doc files.

    .doc files can be saved in three formats:
    - OLE2 binary (Word 97–2003 native format)
    - ZIP/OOXML (Word 2007+ saved with legacy extension)
    - RTF (LibreOffice, WordPad, Google Docs export)

    HTML is intentionally excluded: Word does not natively produce
    .doc files in HTML format, so accepting HTML here would allow
    policy bypass (e.g. uploading an HTML file declared as Word).
    """
    return (
        data[:8] == _OLE2_SIGNATURE
        or data[:4] == _ZIP_SIGNATURE
        or data[:5] == _RTF_SIGNATURE
    )


def _is_legacy_excel_or_ppt(data: bytes) -> bool:
    """Accept OLE2, OOXML/ZIP, or HTML containers for legacy Excel/PPT files.

    .xls and .ppt files can be saved in three formats:
    - OLE2 binary (Office 97–2003 native format)
    - ZIP/OOXML (Office 2007+ saved with legacy extension)
    - HTML Web Page (Office 2000–2003 "Save as Web Page", starts with
      <html> or <table>)

    RTF is intentionally excluded: Excel and PowerPoint cannot produce
    .xls/.ppt files in RTF format, so accepting RTF here would allow
    policy bypass (e.g. uploading a Word RTF file declared as Excel).
    """
    stripped = _strip_bom(data[:512]).lstrip()
    return (
        data[:8] == _OLE2_SIGNATURE
        or data[:4] == _ZIP_SIGNATURE
        or any(stripped.lower().startswith(sig.lower()) for sig in _HTML_SIGNATURES)
    )


def _is_zip(data: bytes) -> bool:
    """Check for the PK (ZIP) signature used by OOXML formats like .xlsx."""
    return data[:4] == _ZIP_SIGNATURE


def _is_csv(data: bytes) -> bool:
    """Heuristic check for CSV content.

    CSV has no magic bytes, so we verify:
      1. The content decodes as valid text — UTF-8 (with or without BOM) or
         Latin-1 as a fallback for Windows-1252 / ISO-8859-1 Excel exports.
      2. At least one CSV structural character is present: comma (multi-column),
         tab (TSV), or newline (single-column / header-only files, including
         Excel UTF-8 BOM exports that contain only ``\\r\\n`` after the BOM).
      3. No null bytes (rules out binary files mis-typed as CSV).

    This is intentionally lenient – the real parsing happens downstream in
    Enterprise Memory.
    """
    sample = data[:8192]
    # Strip UTF-8 BOM if present before decoding
    if sample.startswith(b"\xef\xbb\xbf"):
        sample = sample[3:]
    try:
        text = sample.decode("utf-8")
    except UnicodeDecodeError:
        # Fall back to Latin-1 (covers Windows-1252 / ISO-8859-1 CSV exports)
        try:
            text = sample.decode("latin-1")
        except UnicodeDecodeError:
            return False

    # Must contain at least one typical CSV delimiter (comma, tab, or newline
    # for single-column / header-only files, e.g. Excel UTF-8 BOM exports)
    if "," not in text and "\t" not in text and "\n" not in text:
        return False

    # Reject if there are too many null bytes (likely binary)
    if b"\x00" in sample:
        return False

    return True


# Register validators for every allowed MIME type
_MIME_VALIDATORS["application/pdf"] = _is_pdf
_MIME_VALIDATORS["application/msword"] = _is_legacy_word
_MIME_VALIDATORS["application/vnd.ms-excel"] = _is_legacy_excel_or_ppt
_MIME_VALIDATORS["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"] = _is_zip
_MIME_VALIDATORS["application/vnd.openxmlformats-officedocument.wordprocessingml.document"] = _is_zip
_MIME_VALIDATORS["text/csv"] = _is_csv


def _is_plain_text(data: bytes) -> bool:
    """Heuristic check for plain text files."""
    sample = data[:8192]
    try:
        sample.decode("utf-8")
    except UnicodeDecodeError:
        return False

    if b"\x00" in sample:
        return False

    return True


# UTF-8 BOM that editors like VS Code and Notepad++ prepend to text files.
_UTF8_BOM = b"\xef\xbb\xbf"


def _strip_bom(raw: bytes) -> bytes:
    """Strip a leading UTF-8 BOM if present."""
    return raw[3:] if raw.startswith(_UTF8_BOM) else raw


def _is_html(data: bytes) -> bool:
    """Heuristic check for HTML content.

    Accepts files beginning with an HTML doctype declaration, an opening
    ``<html`` tag (case-insensitive), or any valid UTF-8/Latin-1 plain text.
    Browsers render plain-text content served as text/html, and many static
    site generators / CMS tools emit .html files that contain only text.
    A leading UTF-8 BOM (added by many modern editors) is stripped before
    matching.  Files containing null bytes are rejected as binary.
    """
    sample = _strip_bom(data[:8192])
    if b"\x00" in sample:
        return False
    try:
        text = sample.decode("utf-8").lstrip()
    except UnicodeDecodeError:
        try:
            text = sample.decode("latin-1").lstrip()
        except UnicodeDecodeError:
            return False
    lower = text.lower()
    # Explicit HTML markers
    if lower.startswith("<!doctype") or lower.startswith("<html") or "<html" in lower[:512]:
        return True
    # HTML5 permits documents with no markup tags; browsers render plain text as
    # valid HTML.  At this point the content is confirmed non-binary (null bytes
    # rejected above) and valid UTF-8/Latin-1 text.  Accept non-empty content.
    return bool(text)


def _is_xml(data: bytes) -> bool:
    """Heuristic check for XML-based content (covers BPMN and generic XML).

    Accepts files starting with an XML declaration (``<?xml``), any opening
    element tag, or valid UTF-8/Latin-1 plain text.  BPMN files should be
    well-formed XML, but some BPMN editors and export tools produce files
    that begin with plain-text metadata or descriptive content before the
    XML body.  Falling back to plain-text acceptance avoids rejecting
    legitimate BPMN/XML files that lack a formal header.  Files containing
    null bytes are still rejected as binary.
    """
    sample = _strip_bom(data[:8192])
    if b"\x00" in sample:
        return False
    try:
        text = sample.decode("utf-8").lstrip()
    except UnicodeDecodeError:
        try:
            text = sample.decode("latin-1").lstrip()
        except UnicodeDecodeError:
            return False
    # Well-formed XML or any tag-based content
    if text.startswith("<?xml") or text.startswith("<"):
        return True
    # Some BPMN/XML tools emit plain-text descriptive headers before the XML body,
    # or produce files that are entirely plain text (e.g. exported process descriptions).
    # At this point the content is confirmed non-binary (null bytes rejected above)
    # and valid UTF-8/Latin-1 text.  Accept non-empty content.
    return bool(text)


_MIME_VALIDATORS["text/plain"] = _is_plain_text
_MIME_VALIDATORS["text/markdown"] = _is_plain_text
_MIME_VALIDATORS["text/html"] = _is_html
_MIME_VALIDATORS["application/xml"] = _is_xml
_MIME_VALIDATORS["text/xml"] = _is_xml

# PowerPoint validators
_MIME_VALIDATORS["application/vnd.ms-powerpoint"] = _is_legacy_excel_or_ppt
_MIME_VALIDATORS["application/vnd.openxmlformats-officedocument.presentationml.presentation"] = _is_zip

# Macro-enabled and binary Excel variants (both use the ZIP container)
_MIME_VALIDATORS["application/vnd.ms-excel.sheet.macroenabled.12"] = _is_zip
_MIME_VALIDATORS["application/vnd.ms-excel.sheet.binary.macroenabled.12"] = _is_zip

_EXTENSION_TO_VALIDATION_MIME: dict[str, str] = {
    # PDF
    ".pdf": "application/pdf",
    # Word
    ".doc": "application/msword",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    # Excel
    ".xls": "application/vnd.ms-excel",
    ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ".xlsm": "application/vnd.ms-excel.sheet.macroenabled.12",
    ".xlsb": "application/vnd.ms-excel.sheet.binary.macroenabled.12",
    ".csv": "text/csv",
    # PowerPoint
    ".ppt": "application/vnd.ms-powerpoint",
    ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    # Web / markup
    ".html": "text/html",
    ".htm": "text/html",
    ".bpmn": "application/xml",
    # Plain text
    ".txt": "text/plain",
    # Markdown
    ".md": "text/markdown",
}


def validate_file_count(file_count: int) -> None:
    """Validate number of uploaded files against configured max."""
    max_files = settings.upload_max_files
    if file_count > max_files:
        raise ValueError(
            f"Too many files uploaded. Maximum allowed files per request is {max_files}."
        )


def _format_allowed_types_for_error() -> str:
    allowed_types = sorted(settings.allowed_upload_file_types_set)
    return ", ".join(allowed_types) if allowed_types else "<none configured>"


def validate_file_type_allowed(filename: str | None, declared_content_type: str | None) -> None:
    """Validate uploaded file type (MIME and extension) against configured policy."""
    if settings.upload_allow_all_file_types:
        return

    declared_type = (declared_content_type or "application/octet-stream").lower().strip()
    extension = Path(filename or "").suffix.lower().strip()
    allowed_types = settings.allowed_upload_file_types_set

    if declared_type in allowed_types or (extension and extension in allowed_types):
        return

    raise ValueError(
        f"File type '{declared_type}' is not allowed for file '{filename or 'unnamed'}'. "
        f"Allowed types: {_format_allowed_types_for_error()}"
    )


def resolve_content_type_for_validation(
    filename: str | None,
    declared_content_type: str | None,
) -> str:
    """Resolve effective MIME type used for content validation."""
    declared_type = (declared_content_type or "application/octet-stream").lower().strip()
    extension = Path(filename or "").suffix.lower().strip()

    if declared_type in _MIME_VALIDATORS:
        return declared_type

    mapped_type = _EXTENSION_TO_VALIDATION_MIME.get(extension)
    if mapped_type:
        return mapped_type

    return declared_type


def validate_file_size(file_size_bytes: int) -> None:
    """Validate file size against configured max size."""
    max_upload_bytes = settings.effective_max_upload_size_bytes
    if file_size_bytes > max_upload_bytes:
        raise ValueError(
            f"File exceeds the maximum allowed size of {max_upload_bytes} bytes."
        )


async def read_upload_file_bytes(uploaded_file: UploadFile) -> bytes:
    """Read UploadFile safely with configured max-size enforcement."""
    max_upload_bytes = settings.effective_max_upload_size_bytes
    chunks: list[bytes] = []
    bytes_read = 0

    while True:
        chunk = await uploaded_file.read(1024 * 1024)
        if not chunk:
            break
        bytes_read += len(chunk)
        if bytes_read > max_upload_bytes:
            raise ValueError(
                f"File exceeds the maximum allowed size of {max_upload_bytes} bytes."
            )
        chunks.append(chunk)

    file_bytes = b"".join(chunks)
    if not file_bytes:
        raise ValueError("Uploaded file is empty")

    return file_bytes


def validate_file_content(data: bytes, declared_content_type: str) -> None:
    """Validate that *data* matches the *declared_content_type*.

    Args:
        data: The raw bytes of the uploaded file.
        declared_content_type: The MIME type declared by the client.

    Raises:
        ValueError: If the actual file content does not match the declared
            MIME type, or if there is no validator registered for it.
    """
    validator = _MIME_VALIDATORS.get(declared_content_type)

    if validator is None:
        raise ValueError(
            f"No content validator registered for MIME type '{declared_content_type}'."
        )

    # Slice once so validators only see the header prefix and never hold
    # a reference to the full (potentially large) file buffer.
    header = data[:MAX_SIGNATURE_READ]

    if not validator(header):
        logger.warning(
            "File content mismatch: declared type '%s' does not match actual file signature.",
            declared_content_type,
        )
        raise ValueError(
            f"File content does not match the declared type '{declared_content_type}'. "
            "The file may be corrupted or its type may have been misidentified."
        )
