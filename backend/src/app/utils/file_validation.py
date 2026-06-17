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


def _is_zip(data: bytes) -> bool:
    """Check for the PK (ZIP) signature used by OOXML formats like .xlsx."""
    return data[:4] == _ZIP_SIGNATURE


def _is_csv(data: bytes) -> bool:
    """Heuristic check for CSV content.

    CSV has no magic bytes, so we verify that the content is valid UTF-8 (or
    ASCII) text and contains at least one comma or tab delimiter within the
    first 8 KB.  This is intentionally lenient – the real parsing happens
    downstream in Enterprise Memory.
    """
    sample = data[:8192]
    try:
        text = sample.decode("utf-8")
    except UnicodeDecodeError:
        return False

    # Must contain at least one typical CSV delimiter
    if "," not in text and "\t" not in text:
        return False

    # Reject if there are too many null bytes (likely binary)
    if b"\x00" in sample:
        return False

    return True


# Register validators for every allowed MIME type
_MIME_VALIDATORS["application/pdf"] = _is_pdf
_MIME_VALIDATORS["application/msword"] = _is_ole2
_MIME_VALIDATORS["application/vnd.ms-excel"] = _is_ole2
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


def _is_html(data: bytes) -> bool:
    """Heuristic check for HTML content.

    Accepts files beginning with an HTML doctype declaration or an opening
    ``<html`` tag (case-insensitive).  Both UTF-8 and Latin-1 encodings are
    tolerated because HTML files are not always well-labelled.
    """
    sample = data[:8192]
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
    return lower.startswith("<!doctype html") or lower.startswith("<html") or "<html" in lower[:512]


def _is_xml(data: bytes) -> bool:
    """Heuristic check for XML-based content (covers BPMN and generic XML).

    Accepts files starting with an XML declaration (``<?xml``) or any opening
    element tag.  BPMN files are always well-formed XML, so this validator
    doubles for both ``application/xml`` and ``text/xml``.
    """
    sample = data[:8192]
    if b"\x00" in sample:
        return False
    try:
        text = sample.decode("utf-8").lstrip()
    except UnicodeDecodeError:
        try:
            text = sample.decode("latin-1").lstrip()
        except UnicodeDecodeError:
            return False
    return text.startswith("<?xml") or text.startswith("<")


_MIME_VALIDATORS["text/plain"] = _is_plain_text
_MIME_VALIDATORS["text/markdown"] = _is_plain_text
_MIME_VALIDATORS["text/html"] = _is_html
_MIME_VALIDATORS["application/xml"] = _is_xml
_MIME_VALIDATORS["text/xml"] = _is_xml

# PowerPoint validators
_MIME_VALIDATORS["application/vnd.ms-powerpoint"] = _is_ole2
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
