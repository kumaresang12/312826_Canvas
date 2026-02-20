"""Server-side file content validation using magic bytes.

Prevents clients from spoofing the Content-Type header by inspecting the
actual binary signature of the uploaded file.
"""

from __future__ import annotations

import logging
from typing import Callable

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
_MIME_VALIDATORS["application/vnd.ms-excel"] = _is_ole2
_MIME_VALIDATORS["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"] = _is_zip
_MIME_VALIDATORS["text/csv"] = _is_csv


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
