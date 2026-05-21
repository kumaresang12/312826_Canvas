"""Tests for app.guardrails.extractors."""

import unittest

from app.guardrails.extractors import SKIPPED, ExtractResult, extract_text


_MIME_TXT = "text/plain"
_MIME_CSV = "text/csv"
_MIME_DOC_LEGACY = "application/msword"


class ExtractTextTest(unittest.TestCase):
    def test_plain_text_round_trip(self):
        body = b"hello world\nsecond line"
        result = extract_text(body, _MIME_TXT)
        self.assertEqual(result.text, "hello world\nsecond line")
        self.assertEqual(result.parser, "utf-8")
        self.assertFalse(result.truncated)
        self.assertFalse(result.is_empty)

    def test_csv_round_trip(self):
        body = b"a,b,c\n1,2,3\n"
        result = extract_text(body, _MIME_CSV)
        self.assertIn("a,b,c", result.text)
        self.assertEqual(result.parser, "utf-8")

    def test_legacy_doc_returns_skipped(self):
        # We never try to parse OLE2 .doc/.xls — caller fails open.
        result = extract_text(b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1payload", _MIME_DOC_LEGACY)
        self.assertIs(result, SKIPPED)

    def test_unknown_mime_returns_skipped(self):
        result = extract_text(b"anything", "application/octet-stream")
        self.assertIs(result, SKIPPED)

    def test_invalid_utf8_falls_back_to_replacement(self):
        # decode(errors="replace") never raises, so the result is non-empty but
        # contains the U+FFFD replacement character. We just check it doesn't
        # blow up and stays in the "extracted" branch.
        result = extract_text(b"\xff\xfeabc", _MIME_TXT)
        self.assertTrue(result.text)
        self.assertEqual(result.parser, "utf-8")

    def test_truncation_samples_head_middle_tail(self):
        # Build a string longer than max_chars and check that we sampled three
        # slices and joined them with markers.
        body = ("HEAD" * 100 + "MIDDLEX" * 100 + "TAIL" * 100).encode("utf-8")
        result = extract_text(body, _MIME_TXT, max_chars=120)
        self.assertTrue(result.truncated)
        self.assertIn("[...]", result.text)
        # Two separators expected
        self.assertEqual(result.text.count("[...]"), 2)
        self.assertLessEqual(len(result.text), 120 + len("\n[...]\n") * 2 + 8)

    def test_empty_extraction_marks_is_empty(self):
        result = ExtractResult(text="   \n\t", parser="utf-8", truncated=False)
        self.assertTrue(result.is_empty)


if __name__ == "__main__":
    unittest.main()
