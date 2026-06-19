"""Unit tests for app.utils.file_validation magic-byte validators.

Covers:
- Per-format validator functions (_is_legacy_word, _is_legacy_excel_or_ppt,
  _is_zip, _is_pdf, _is_csv, _is_html, _is_xml)
- Separation of Word vs Excel/PPT container rules (RTF vs HTML exclusivity)
- BOM-prefixed HTML and XML acceptance
- Binary content rejection across all validators
- validate_file_content integration (correct MIME routing and error messages)
"""

from __future__ import annotations

import unittest

from app.utils.file_validation import (
    _is_csv,
    _is_html,
    _is_legacy_excel_or_ppt,
    _is_legacy_word,
    _is_pdf,
    _is_plain_text,
    _is_xml,
    _is_zip,
    validate_file_content,
)

# ---------------------------------------------------------------------------
# Shared magic-byte constants (copied from the module under test for clarity)
# ---------------------------------------------------------------------------
_OLE2 = b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"
_ZIP = b"PK\x03\x04"
_RTF = b"{\\rtf1\\ansi some content here"
_PDF = b"%PDF-1.4 content"
_UTF8_BOM = b"\xef\xbb\xbf"
_NULL_BYTES = b"\x00\x01\x02\x03binary content\x00"


# ---------------------------------------------------------------------------
# _is_legacy_word  (OLE2 | ZIP | RTF — HTML excluded)
# ---------------------------------------------------------------------------
class TestIsLegacyWord(unittest.TestCase):
    def test_accepts_ole2(self):
        self.assertTrue(_is_legacy_word(_OLE2 + b"\x00" * 100))

    def test_accepts_zip(self):
        self.assertTrue(_is_legacy_word(_ZIP + b"\x00" * 100))

    def test_accepts_rtf(self):
        self.assertTrue(_is_legacy_word(_RTF))

    def test_rejects_html_table(self):
        """HTML-as-.doc should be rejected (policy bypass guard)."""
        self.assertFalse(_is_legacy_word(b"<table><tr><td>data</td></tr></table>"))

    def test_rejects_html_tag(self):
        self.assertFalse(_is_legacy_word(b"<html><body>hello</body></html>"))

    def test_rejects_plain_text(self):
        self.assertFalse(_is_legacy_word(b"Alexander the Great was the king"))

    def test_rejects_pdf(self):
        self.assertFalse(_is_legacy_word(_PDF))

    def test_rejects_null_bytes(self):
        self.assertFalse(_is_legacy_word(_NULL_BYTES))

    def test_rejects_empty(self):
        self.assertFalse(_is_legacy_word(b""))


# ---------------------------------------------------------------------------
# _is_legacy_excel_or_ppt  (OLE2 | ZIP | HTML — RTF excluded)
# ---------------------------------------------------------------------------
class TestIsLegacyExcelOrPpt(unittest.TestCase):
    def test_accepts_ole2(self):
        self.assertTrue(_is_legacy_excel_or_ppt(_OLE2 + b"\x00" * 100))

    def test_accepts_zip(self):
        self.assertTrue(_is_legacy_excel_or_ppt(_ZIP + b"\x00" * 100))

    def test_accepts_html_table(self):
        """Excel Web Page export starts with <table>."""
        self.assertTrue(_is_legacy_excel_or_ppt(b"<table><tr><td>0</td></tr></table>"))

    def test_accepts_html_tag(self):
        """PPT Web Page export starts with <html>."""
        self.assertTrue(_is_legacy_excel_or_ppt(b"<html><body><h1>Slides</h1></body></html>"))

    def test_accepts_html_doctype(self):
        self.assertTrue(_is_legacy_excel_or_ppt(b"<!doctype html><html></html>"))

    def test_accepts_bom_prefixed_html(self):
        self.assertTrue(_is_legacy_excel_or_ppt(_UTF8_BOM + b"<html><body></body></html>"))

    def test_rejects_rtf(self):
        """RTF should be rejected for Excel/PPT (policy bypass guard)."""
        self.assertFalse(_is_legacy_excel_or_ppt(_RTF))

    def test_rejects_plain_text(self):
        self.assertFalse(_is_legacy_excel_or_ppt(b"Alexander the Great was the king"))

    def test_rejects_pdf(self):
        self.assertFalse(_is_legacy_excel_or_ppt(_PDF))

    def test_rejects_null_bytes(self):
        self.assertFalse(_is_legacy_excel_or_ppt(_NULL_BYTES))

    def test_rejects_empty(self):
        self.assertFalse(_is_legacy_excel_or_ppt(b""))

    def test_html_case_insensitive_TABLE(self):
        self.assertTrue(_is_legacy_excel_or_ppt(b"<TABLE><TR><TD>x</TD></TR></TABLE>"))

    def test_html_case_insensitive_HTML(self):
        self.assertTrue(_is_legacy_excel_or_ppt(b"<HTML><BODY></BODY></HTML>"))


# ---------------------------------------------------------------------------
# _is_zip  (strict ZIP-only: .xlsx, .docx, .pptx, .xlsm, .xlsb)
# ---------------------------------------------------------------------------
class TestIsZip(unittest.TestCase):
    def test_accepts_zip(self):
        self.assertTrue(_is_zip(_ZIP + b"\x00" * 100))

    def test_rejects_ole2(self):
        self.assertFalse(_is_zip(_OLE2 + b"\x00" * 100))

    def test_rejects_rtf(self):
        self.assertFalse(_is_zip(_RTF))

    def test_rejects_html(self):
        self.assertFalse(_is_zip(b"<html></html>"))

    def test_rejects_empty(self):
        self.assertFalse(_is_zip(b""))


# ---------------------------------------------------------------------------
# _is_pdf
# ---------------------------------------------------------------------------
class TestIsPdf(unittest.TestCase):
    def test_accepts_pdf(self):
        self.assertTrue(_is_pdf(b"%PDF-1.4 report content"))

    def test_rejects_non_pdf(self):
        self.assertFalse(_is_pdf(b"not a pdf"))

    def test_rejects_empty(self):
        self.assertFalse(_is_pdf(b""))


# ---------------------------------------------------------------------------
# _is_csv
# ---------------------------------------------------------------------------
class TestIsCsv(unittest.TestCase):
    def test_accepts_comma_csv(self):
        self.assertTrue(_is_csv(b"ID,Name,Value\n1,Alice,100\n"))

    def test_accepts_tab_csv(self):
        self.assertTrue(_is_csv(b"ID\tName\tValue\n1\tAlice\t100\n"))

    def test_rejects_no_delimiter(self):
        self.assertFalse(_is_csv(b"plain text without any delimiter here"))

    def test_rejects_null_bytes(self):
        self.assertFalse(_is_csv(b"ID,Name\x00corrupt"))

    def test_rejects_empty(self):
        self.assertFalse(_is_csv(b""))


# ---------------------------------------------------------------------------
# _is_html
# ---------------------------------------------------------------------------
class TestIsHtml(unittest.TestCase):
    def test_accepts_doctype(self):
        self.assertTrue(_is_html(b"<!doctype html><html><body></body></html>"))

    def test_accepts_html_tag(self):
        self.assertTrue(_is_html(b"<html><head></head><body>Hi</body></html>"))

    def test_accepts_bom_html(self):
        self.assertTrue(_is_html(_UTF8_BOM + b"<html></html>"))

    def test_accepts_plain_text(self):
        """Plain text is valid HTML5 (browsers render it as text)."""
        self.assertTrue(_is_html(b"Alexander the Great was the king of Macedon"))

    def test_accepts_html_uppercase(self):
        self.assertTrue(_is_html(b"<HTML><BODY>content</BODY></HTML>"))

    def test_rejects_null_bytes(self):
        self.assertFalse(_is_html(_NULL_BYTES))

    def test_rejects_invalid_encoding(self):
        self.assertFalse(_is_html(b"\xff\xfe" + b"\x00" * 20))

    def test_rejects_empty(self):
        self.assertFalse(_is_html(b""))


# ---------------------------------------------------------------------------
# _is_xml  (BPMN, application/xml, text/xml)
# ---------------------------------------------------------------------------
class TestIsXml(unittest.TestCase):
    def test_accepts_xml_declaration(self):
        self.assertTrue(_is_xml(b'<?xml version="1.0"?><root/>'))

    def test_accepts_opening_tag(self):
        self.assertTrue(_is_xml(b"<definitions xmlns='http://bpmn'></definitions>"))

    def test_accepts_bom_xml(self):
        self.assertTrue(_is_xml(_UTF8_BOM + b'<?xml version="1.0"?><root/>'))

    def test_accepts_plain_text(self):
        """Some BPMN tools emit plain-text files with a .bpmn extension."""
        self.assertTrue(_is_xml(b"Alexander the Great was the king of Macedon"))

    def test_rejects_null_bytes(self):
        self.assertFalse(_is_xml(_NULL_BYTES))

    def test_rejects_invalid_encoding(self):
        self.assertFalse(_is_xml(b"\xff\xfe" + b"\x00" * 20))

    def test_rejects_empty(self):
        self.assertFalse(_is_xml(b""))


# ---------------------------------------------------------------------------
# validate_file_content integration — correct MIME routing
# ---------------------------------------------------------------------------
class TestValidateFileContent(unittest.TestCase):
    """Ensure validate_file_content routes each MIME type to the right validator."""

    # Word
    def test_msword_accepts_ole2(self):
        validate_file_content(_OLE2 + b"\x00" * 100, "application/msword")

    def test_msword_accepts_rtf(self):
        validate_file_content(_RTF, "application/msword")

    def test_msword_accepts_zip(self):
        validate_file_content(_ZIP + b"\x00" * 100, "application/msword")

    def test_msword_rejects_html(self):
        with self.assertRaises(ValueError):
            validate_file_content(b"<table><tr><td>data</td></tr></table>", "application/msword")

    # Excel
    def test_excel_accepts_ole2(self):
        validate_file_content(_OLE2 + b"\x00" * 100, "application/vnd.ms-excel")

    def test_excel_accepts_html_table(self):
        validate_file_content(b"<table><tr><td>0</td></tr></table>", "application/vnd.ms-excel")

    def test_excel_accepts_zip(self):
        validate_file_content(_ZIP + b"\x00" * 100, "application/vnd.ms-excel")

    def test_excel_rejects_rtf(self):
        with self.assertRaises(ValueError):
            validate_file_content(_RTF, "application/vnd.ms-excel")

    # PowerPoint
    def test_ppt_accepts_ole2(self):
        validate_file_content(_OLE2 + b"\x00" * 100, "application/vnd.ms-powerpoint")

    def test_ppt_accepts_html(self):
        validate_file_content(b"<html><body><h1>Slides</h1></body></html>", "application/vnd.ms-powerpoint")

    def test_ppt_rejects_rtf(self):
        with self.assertRaises(ValueError):
            validate_file_content(_RTF, "application/vnd.ms-powerpoint")

    # OOXML (strict ZIP)
    def test_xlsx_accepts_zip(self):
        validate_file_content(_ZIP + b"\x00" * 100, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")

    def test_xlsx_rejects_ole2(self):
        with self.assertRaises(ValueError):
            validate_file_content(_OLE2 + b"\x00" * 100, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")

    def test_docx_accepts_zip(self):
        validate_file_content(_ZIP + b"\x00" * 100, "application/vnd.openxmlformats-officedocument.wordprocessingml.document")

    # HTML / XML
    def test_text_html_accepts_plain_text(self):
        validate_file_content(b"Alexander the Great was the king", "text/html")

    def test_text_html_rejects_binary(self):
        with self.assertRaises(ValueError):
            validate_file_content(_NULL_BYTES, "text/html")

    def test_application_xml_accepts_xml_declaration(self):
        validate_file_content(b'<?xml version="1.0"?><root/>', "application/xml")

    def test_application_xml_accepts_plain_text(self):
        validate_file_content(b"Alexander the Great was the king", "application/xml")

    def test_application_xml_rejects_binary(self):
        with self.assertRaises(ValueError):
            validate_file_content(_NULL_BYTES, "application/xml")

    # PDF
    def test_pdf_accepts_pdf(self):
        validate_file_content(_PDF, "application/pdf")

    def test_pdf_rejects_non_pdf(self):
        with self.assertRaises(ValueError):
            validate_file_content(b"not a pdf", "application/pdf")

    # Unknown MIME type
    def test_unknown_mime_raises(self):
        with self.assertRaises(ValueError):
            validate_file_content(b"data", "application/unknown-type")

    # Cross-type spoofing guards
    def test_rtf_cannot_spoof_excel(self):
        """RTF content declared as Excel MIME should be rejected."""
        with self.assertRaises(ValueError):
            validate_file_content(_RTF, "application/vnd.ms-excel")

    def test_html_cannot_spoof_word(self):
        """HTML content declared as Word MIME should be rejected."""
        with self.assertRaises(ValueError):
            validate_file_content(b"<html><body>hello</body></html>", "application/msword")

    def test_ole2_cannot_spoof_xlsx(self):
        """OLE2 content declared as xlsx (strict ZIP) should be rejected."""
        with self.assertRaises(ValueError):
            validate_file_content(
                _OLE2 + b"\x00" * 100,
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            )


if __name__ == "__main__":
    unittest.main()
