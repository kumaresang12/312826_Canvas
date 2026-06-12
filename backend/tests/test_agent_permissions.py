"""Unit tests for the agent permission taxonomy & per-type policy (RIAI-6196, Phase 3)."""

import unittest

from app.core import permissions
from app.core.permissions import PermissionScopeError, validate_permissions


class AllowedPermissionsTest(unittest.TestCase):
    def test_known_type_returns_its_policy(self):
        allowed = permissions.allowed_permissions_for("classifier")
        self.assertEqual(allowed, permissions.PERMISSION_POLICY["classifier"])

    def test_unknown_type_falls_back_to_default(self):
        allowed = permissions.allowed_permissions_for("does-not-exist")
        self.assertEqual(
            allowed,
            permissions.PERMISSION_POLICY[permissions.DEFAULT_AGENT_TYPE],
        )

    def test_none_type_falls_back_to_default(self):
        self.assertEqual(
            permissions.allowed_permissions_for(None),
            permissions.PERMISSION_POLICY[permissions.DEFAULT_AGENT_TYPE],
        )

    def test_returned_set_is_a_copy(self):
        allowed = permissions.allowed_permissions_for("assistant")
        allowed.add("tools:mcp")
        self.assertNotIn("tools:mcp", permissions.PERMISSION_POLICY["assistant"])


class ValidatePermissionsTest(unittest.TestCase):
    def test_subset_is_accepted_and_returned_unchanged(self):
        requested = ["agent:invoke", "kb:read"]
        self.assertEqual(validate_permissions("assistant", requested), requested)

    def test_empty_is_accepted(self):
        self.assertEqual(validate_permissions("assistant", []), [])
        self.assertEqual(validate_permissions("assistant", None), [])

    def test_wildcards_are_rejected(self):
        with self.assertRaises(PermissionScopeError) as ctx:
            validate_permissions("executor", ["agent:*"])
        self.assertEqual(ctx.exception.status_code, 422)
        self.assertIn("agent:*", ctx.exception.details["wildcards"])

    def test_out_of_scope_is_rejected_with_details(self):
        with self.assertRaises(PermissionScopeError) as ctx:
            # classifier policy does not include memory:write
            validate_permissions("classifier", ["agent:invoke", "memory:write"])
        self.assertEqual(ctx.exception.status_code, 422)
        self.assertIn("memory:write", ctx.exception.details["unauthorized"])

    def test_executor_allows_mcp(self):
        self.assertEqual(
            validate_permissions("executor", ["tools:mcp"]),
            ["tools:mcp"],
        )


if __name__ == "__main__":
    unittest.main()
