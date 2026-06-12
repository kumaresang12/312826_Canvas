"""Unit tests for audit-log redaction of sensitive values (RIAI-6196, Phase 5)."""

import unittest

from app.services.audit_service import _REDACTED, _is_sensitive_key, _redact


class IsSensitiveKeyTest(unittest.TestCase):
    def test_marks_obvious_secret_keys(self):
        for key in ("password", "API_KEY", "secret_key", "Authorization", "raw_key_hash", "credential"):
            self.assertTrue(_is_sensitive_key(key), key)

    def test_non_sensitive_keys_pass_through(self):
        for key in ("agent_id", "permission", "name", "status"):
            self.assertFalse(_is_sensitive_key(key), key)


class RedactTest(unittest.TestCase):
    def test_redacts_top_level_sensitive_values(self):
        out = _redact({"password": "hunter2", "name": "Ada"})
        self.assertEqual(out["password"], _REDACTED)
        self.assertEqual(out["name"], "Ada")

    def test_redacts_nested_and_lists(self):
        payload = {
            "user": {"name": "Ada", "api_key": "abc123"},
            "creds": [{"secret": "s1"}, {"label": "ok"}],
        }
        out = _redact(payload)
        self.assertEqual(out["user"]["name"], "Ada")
        self.assertEqual(out["user"]["api_key"], _REDACTED)
        self.assertEqual(out["creds"][0]["secret"], _REDACTED)
        self.assertEqual(out["creds"][1]["label"], "ok")

    def test_does_not_mutate_input(self):
        payload = {"token": "t"}
        _redact(payload)
        self.assertEqual(payload["token"], "t")

    def test_scalars_pass_through(self):
        self.assertEqual(_redact("plain"), "plain")
        self.assertEqual(_redact(42), 42)
        self.assertIsNone(_redact(None))


if __name__ == "__main__":
    unittest.main()
