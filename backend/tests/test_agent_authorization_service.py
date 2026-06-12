"""Unit tests for the agent authorization engine (RIAI-6196, Phase 3).

The local fast-path and ``require_invoke`` flow are exercised with the registry
lookup, OPA call, and audit emitter all stubbed so no DB/network is required.
"""

import unittest
from datetime import datetime, timedelta, timezone

from app.api.exceptions import ForbiddenError, NotFoundError
from app.services import authorization_service as authz


def _agent(**overrides) -> dict:
    base = {
        "agent_id": "00000000-0000-0000-0000-000000000001",
        "public_id": "agt_01J9K2XZ4P8QRVW3MNBD5T6YCH",
        "tenant_id": "tenant-a",
        "lifecycle_status": "active",
        "permissions": ["agent:invoke", "kb:read"],
        "expires_at": None,
    }
    base.update(overrides)
    return base


class IsExpiredTest(unittest.TestCase):
    def test_no_expiry_is_not_expired(self):
        self.assertFalse(authz._is_expired(_agent(expires_at=None)))

    def test_future_expiry_is_not_expired(self):
        future = (datetime.now(timezone.utc) + timedelta(days=1)).isoformat()
        self.assertFalse(authz._is_expired(_agent(expires_at=future)))

    def test_past_expiry_is_expired(self):
        past = (datetime.now(timezone.utc) - timedelta(days=1)).isoformat()
        self.assertTrue(authz._is_expired(_agent(expires_at=past)))

    def test_garbage_expiry_is_not_expired(self):
        self.assertFalse(authz._is_expired(_agent(expires_at="not-a-date")))


class CheckTest(unittest.TestCase):
    def test_active_with_permission_allowed(self):
        self.assertTrue(authz.check(_agent(), "agent:invoke"))

    def test_active_missing_permission_denied(self):
        self.assertFalse(authz.check(_agent(permissions=["kb:read"]), "agent:invoke"))

    def test_empty_permissions_treated_as_legacy_unrestricted(self):
        self.assertTrue(authz.check(_agent(permissions=[]), "agent:invoke"))

    def test_suspended_denied(self):
        self.assertFalse(authz.check(_agent(lifecycle_status="suspended"), "agent:invoke"))

    def test_expired_denied(self):
        past = (datetime.now(timezone.utc) - timedelta(days=1)).isoformat()
        self.assertFalse(authz.check(_agent(expires_at=past), "agent:invoke"))


class OpaInputTest(unittest.TestCase):
    def test_input_shape(self):
        doc = authz._opa_input(_agent(), "tenant-a", ["role-x"], {"sub": "u1"}, "agent:invoke")
        self.assertEqual(doc["tenant_id"], "tenant-a")
        self.assertEqual(doc["identity"]["roles"], ["role-x"])
        self.assertEqual(doc["jwt"], {"sub": "u1"})
        self.assertEqual(doc["agent"]["permission"], "agent:invoke")
        self.assertEqual(doc["agent"]["agent_id"], "agt_01J9K2XZ4P8QRVW3MNBD5T6YCH")


class RequireInvokeTest(unittest.TestCase):
    def setUp(self):
        self._orig = {
            "enabled": authz.settings.agent_identity_enabled,
            "enforce": authz.settings.opa_enforce,
            "url": authz.settings.opa_decision_url,
        }
        self._orig_get = authz.get_agent_by_id
        self._orig_emit = authz.emit_audit_event
        self.audits = []
        authz.emit_audit_event = lambda **kw: self.audits.append(kw)
        authz.settings.opa_decision_url = ""  # disable OPA call by default

    def tearDown(self):
        authz.settings.agent_identity_enabled = self._orig["enabled"]
        authz.settings.opa_enforce = self._orig["enforce"]
        authz.settings.opa_decision_url = self._orig["url"]
        authz.get_agent_by_id = self._orig_get
        authz.emit_audit_event = self._orig_emit

    def test_noop_when_identity_disabled(self):
        authz.settings.agent_identity_enabled = False
        authz.get_agent_by_id = lambda **kw: (_ for _ in ()).throw(AssertionError("should not be called"))
        # Must return without touching the registry.
        self.assertIsNone(authz.require_invoke("a", "tenant-a"))
        self.assertEqual(self.audits, [])

    def test_missing_agent_raises_not_found(self):
        authz.settings.agent_identity_enabled = True
        authz.get_agent_by_id = lambda **kw: None
        with self.assertRaises(NotFoundError):
            authz.require_invoke("missing", "tenant-a")

    def test_allowed_agent_passes_without_audit(self):
        authz.settings.agent_identity_enabled = True
        authz.get_agent_by_id = lambda **kw: _agent()
        self.assertIsNone(authz.require_invoke("a", "tenant-a"))
        self.assertEqual(self.audits, [])

    def test_denied_log_only_does_not_raise_but_audits(self):
        authz.settings.agent_identity_enabled = True
        authz.settings.opa_enforce = False
        authz.get_agent_by_id = lambda **kw: _agent(lifecycle_status="suspended")
        self.assertIsNone(authz.require_invoke("a", "tenant-a", actor="u1"))
        self.assertEqual(len(self.audits), 1)
        self.assertEqual(self.audits[0]["event_type"], "agent.permission_denied")

    def test_denied_enforced_raises_forbidden_and_audits(self):
        authz.settings.agent_identity_enabled = True
        authz.settings.opa_enforce = True
        authz.get_agent_by_id = lambda **kw: _agent(lifecycle_status="suspended")
        with self.assertRaises(ForbiddenError):
            authz.require_invoke("a", "tenant-a", actor="u1")
        self.assertEqual(len(self.audits), 1)


if __name__ == "__main__":
    unittest.main()
