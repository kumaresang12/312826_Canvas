import { describe, expect, it } from "vitest";

import {
  AGENT_PERMISSION_POLICY,
  AGENT_TYPE_OPTIONS,
  DEFAULT_AGENT_TYPE,
  allowedPermissionsFor,
} from "../../src/components/agent-creation/types";
import { canManageAgents } from "../../src/pages/AgentsPage";

describe("agent identity permission taxonomy", () => {
  it("returns the policy for a known agent type", () => {
    expect(allowedPermissionsFor("classifier")).toEqual(
      AGENT_PERMISSION_POLICY.classifier,
    );
  });

  it("falls back to the default policy for unknown/undefined types", () => {
    const fallback = AGENT_PERMISSION_POLICY[DEFAULT_AGENT_TYPE];
    expect(allowedPermissionsFor(undefined)).toEqual(fallback);
    expect(allowedPermissionsFor("nope")).toEqual(fallback);
  });

  it("only the executor type allows MCP tools", () => {
    expect(allowedPermissionsFor("executor")).toContain("tools:mcp");
    for (const type of AGENT_TYPE_OPTIONS.filter((t) => t !== "executor")) {
      expect(allowedPermissionsFor(type)).not.toContain("tools:mcp");
    }
  });

  it("every type includes the base agent:invoke permission", () => {
    for (const type of AGENT_TYPE_OPTIONS) {
      expect(allowedPermissionsFor(type)).toContain("agent:invoke");
    }
  });
});

describe("canManageAgents role gating", () => {
  it("denies users with no roles", () => {
    expect(canManageAgents(undefined)).toBe(false);
    expect(canManageAgents([])).toBe(false);
    expect(canManageAgents(["viewer", "editor"])).toBe(false);
  });

  it("allows explicit management roles", () => {
    expect(canManageAgents(["admin"])).toBe(true);
    expect(canManageAgents(["platform-admin"])).toBe(true);
    expect(canManageAgents(["agent_admin"])).toBe(true);
  });

  it("allows any admin-suffixed role", () => {
    expect(canManageAgents(["tenant-admin"])).toBe(true);
    expect(canManageAgents(["SecurityAdmin".toLowerCase()])).toBe(true);
  });
});
