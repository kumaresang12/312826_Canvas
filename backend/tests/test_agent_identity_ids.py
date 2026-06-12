"""Unit tests for prefixed, sortable agent identity IDs (RIAI-6196, Phase 0/1)."""

import unittest

from app.core import ids


class AgentIdentityIdsTest(unittest.TestCase):
    def test_agent_public_id_format_and_validation(self):
        value = ids.generate_agent_public_id()
        self.assertTrue(value.startswith("agt_"))
        self.assertTrue(ids.is_valid_prefixed_id(value, ids.AGENT_ID_PREFIX))
        # 'agt' + '_' + 26-char ULID body
        self.assertEqual(len(value), len("agt_") + 26)

    def test_each_entity_uses_its_own_prefix(self):
        self.assertTrue(ids.generate_credential_id().startswith("cred_"))
        self.assertTrue(ids.generate_token_id().startswith("tok_"))
        self.assertTrue(ids.generate_audit_id().startswith("aud_"))

    def test_ids_are_unique(self):
        generated = {ids.generate_agent_public_id() for _ in range(1000)}
        self.assertEqual(len(generated), 1000)

    def test_cross_prefix_validation_rejects_mismatch(self):
        cred = ids.generate_credential_id()
        self.assertFalse(ids.is_valid_prefixed_id(cred, ids.AGENT_ID_PREFIX))
        self.assertTrue(ids.is_valid_prefixed_id(cred, ids.CREDENTIAL_ID_PREFIX))

    def test_invalid_prefix_raises(self):
        with self.assertRaises(ValueError):
            ids.generate_prefixed_id("")
        with self.assertRaises(ValueError):
            ids.generate_prefixed_id("Bad-Prefix")
        with self.assertRaises(ValueError):
            ids.generate_prefixed_id("9leading")

    def test_is_valid_handles_garbage(self):
        self.assertFalse(ids.is_valid_prefixed_id("", ids.AGENT_ID_PREFIX))
        self.assertFalse(ids.is_valid_prefixed_id("agt_short", ids.AGENT_ID_PREFIX))
        # ambiguous Crockford letters (I, L, O, U) are not allowed in the body
        self.assertFalse(
            ids.is_valid_prefixed_id("agt_ILOU" + "0" * 22, ids.AGENT_ID_PREFIX)
        )


if __name__ == "__main__":
    unittest.main()
