"""Unit tests for agent identity tokens: issue/verify/revoke/binding (RIAI-6196, Phase 4/7)."""

import unittest

from app.services import agent_token_service as tok
from app.services import agent_identity_service


def _agent(**overrides) -> dict:
    base = {
        "agent_id": "00000000-0000-0000-0000-000000000001",
        "public_id": "agt_01J9K2XZ4P8QRVW3MNBD5T6YCH",
        "tenant_id": "tenant-a",
        "owner_id": "user-1",
        "permissions": ["agent:invoke", "kb:read"],
        "agent_type": "assistant",
    }
    base.update(overrides)
    return base


class AgentTokenServiceTest(unittest.TestCase):
    def setUp(self):
        self._orig_secret = tok.settings.agent_token_signing_secret
        self._orig_alg = tok.settings.agent_token_algorithm
        self._orig_status = agent_identity_service.get_lifecycle_status
        tok.settings.agent_token_signing_secret = "unit-test-secret"
        tok.settings.agent_token_algorithm = "HS256"
        # Default: the agent is active so verification succeeds.
        agent_identity_service.get_lifecycle_status = lambda *a, **k: agent_identity_service.ACTIVE
        tok._revoked_jtis.clear()

    def tearDown(self):
        tok.settings.agent_token_signing_secret = self._orig_secret
        tok.settings.agent_token_algorithm = self._orig_alg
        agent_identity_service.get_lifecycle_status = self._orig_status
        tok._revoked_jtis.clear()

    def test_issue_and_verify_roundtrip(self):
        issued = tok.issue_agent_token(_agent())
        claims = tok.verify_agent_token(issued["token"], tenant_id="tenant-a")
        self.assertEqual(claims["sub"], "agt_01J9K2XZ4P8QRVW3MNBD5T6YCH")
        self.assertEqual(claims["permissions"], ["agent:invoke", "kb:read"])
        self.assertEqual(claims["token_use"], tok.TOKEN_USE)
        self.assertTrue(claims["jti"].startswith("tok_"))

    def test_revoked_token_is_rejected(self):
        issued = tok.issue_agent_token(_agent())
        tok.revoke_token(issued["jti"])
        self.assertTrue(tok.is_revoked(issued["jti"]))
        with self.assertRaises(tok.AgentTokenError) as ctx:
            tok.verify_agent_token(issued["token"], tenant_id="tenant-a")
        self.assertEqual(ctx.exception.reason, "revoked")

    def test_tampered_token_fails_signature(self):
        issued = tok.issue_agent_token(_agent())
        tampered = issued["token"][:-2] + ("aa" if not issued["token"].endswith("aa") else "bb")
        with self.assertRaises(tok.AgentTokenError) as ctx:
            tok.verify_agent_token(tampered, tenant_id="tenant-a")
        self.assertIn(ctx.exception.reason, {"invalid_signature", "expired"})

    def test_binding_match_and_mismatch(self):
        issued = tok.issue_agent_token(_agent(), binding="session-123")
        # Correct binding verifies.
        claims = tok.verify_agent_token(issued["token"], tenant_id="tenant-a", binding="session-123")
        self.assertEqual(claims["sub"], "agt_01J9K2XZ4P8QRVW3MNBD5T6YCH")
        # Wrong binding is rejected.
        with self.assertRaises(tok.AgentTokenError) as ctx:
            tok.verify_agent_token(issued["token"], tenant_id="tenant-a", binding="other")
        self.assertEqual(ctx.exception.reason, "binding_mismatch")

    def test_inactive_agent_is_rejected(self):
        issued = tok.issue_agent_token(_agent())
        agent_identity_service.get_lifecycle_status = lambda *a, **k: agent_identity_service.SUSPENDED
        with self.assertRaises(tok.AgentTokenError) as ctx:
            tok.verify_agent_token(issued["token"], tenant_id="tenant-a")
        self.assertEqual(ctx.exception.reason, "agent_not_active")

    def test_unknown_agent_is_rejected(self):
        issued = tok.issue_agent_token(_agent())
        agent_identity_service.get_lifecycle_status = lambda *a, **k: None
        with self.assertRaises(tok.AgentTokenError) as ctx:
            tok.verify_agent_token(issued["token"], tenant_id="tenant-a")
        self.assertEqual(ctx.exception.reason, "agent_not_found")

    def test_missing_secret_raises(self):
        tok.settings.agent_token_signing_secret = ""
        with self.assertRaises(tok.AgentTokenError) as ctx:
            tok.issue_agent_token(_agent())
        self.assertEqual(ctx.exception.reason, "token_signing_not_configured")


if __name__ == "__main__":
    unittest.main()
