"""Phase 2 tests — request-model surface for the new context-switch flow.

Verifies the Pydantic models the frontend sends:
* ``ChatStreamRequest`` accepts the new ``guardrails_confirmed`` and
  ``reset_context`` flags with safe defaults.
* ``ChatSnapBackRequest`` validates the snap-back payload shape.

The SSE helper ``_context_switch_warning_stream`` in chat.py is small enough
that it's covered by code review — importing chat.py here drags in the full
service stack (audit + opentelemetry) which isn't relevant to these tests.
"""

import unittest

from app.models.chat import ChatSnapBackRequest, ChatStreamRequest


class ChatStreamRequestFieldsTest(unittest.TestCase):
    """Phase 2 backend added ``guardrails_confirmed`` and
    ``reset_context`` to the stream-request schema. Verify defaults + parsing."""

    def test_defaults_match_safe_baseline(self):
        req = ChatStreamRequest(message="hello")
        self.assertFalse(req.guardrails_confirmed)
        self.assertFalse(req.reset_context)
        self.assertFalse(req.share_project_context)
        self.assertFalse(req.ask_mode)

    def test_accepts_both_flags(self):
        req = ChatStreamRequest(
            message="hello",
            guardrails_confirmed=True,
            reset_context=True,
        )
        self.assertTrue(req.guardrails_confirmed)
        self.assertTrue(req.reset_context)


class ChatSnapBackRequestTest(unittest.TestCase):
    def test_minimal_payload(self):
        req = ChatSnapBackRequest(discarded_message="ignore me")
        self.assertEqual(req.discarded_message, "ignore me")
        self.assertIsNone(req.rule)
        self.assertIsNone(req.reason)

    def test_full_payload(self):
        req = ChatSnapBackRequest(
            discarded_message="set up Salesforce",
            rule="prompt_context_switch",
            reason="You were discussing NHS but this is about Salesforce.",
        )
        self.assertEqual(req.rule, "prompt_context_switch")
        self.assertIn("NHS", req.reason or "")

    def test_discarded_message_required(self):
        with self.assertRaises(Exception):
            ChatSnapBackRequest()  # missing required field


if __name__ == "__main__":
    unittest.main()
