import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import CreateAgentIdentity from "../../src/components/agent-creation/CreateAgentIdentity";
import type { AgentCreationState } from "../../src/components/agent-creation/types";

function Harness({ initial }: { initial?: Partial<AgentCreationState> }) {
  const [state, setState] = useState<AgentCreationState>({
    agentName: "",
    agentIcon: "",
    agentDescription: "",
    protocol: "http",
    ...initial,
  });
  return <CreateAgentIdentity state={state} onStateChange={setState} />;
}

describe("CreateAgentIdentity — identity & access", () => {
  it("scopes the permission selector to the default (assistant) type", () => {
    render(<Harness />);
    expect(screen.getByText("Web search")).toBeTruthy();
    expect(screen.getByText("Read knowledge base")).toBeTruthy();
    // MCP tools are executor-only and must not be offered to an assistant.
    expect(screen.queryByText("MCP tools")).toBeNull();
  });

  it("reveals executor-only permissions when the type changes to executor", () => {
    render(<Harness />);
    fireEvent.change(screen.getByLabelText("Agent Type"), {
      target: { value: "executor" },
    });
    expect(screen.getByText("MCP tools")).toBeTruthy();
  });

  it("toggling a permission updates state", () => {
    render(<Harness />);
    const webSearch = screen
      .getByText("Web search")
      .closest("label")!
      .querySelector("input[type=checkbox]") as HTMLInputElement;
    expect(webSearch.checked).toBe(false);
    fireEvent.click(webSearch);
    expect(webSearch.checked).toBe(true);
  });

  it("prunes out-of-scope permissions when switching to a narrower type", () => {
    // Start as executor with an executor-only permission selected.
    render(
      <Harness initial={{ agentType: "executor", permissions: ["tools:mcp"] }} />,
    );
    expect(screen.getByText("MCP tools")).toBeTruthy();
    // classifier cannot hold tools:mcp — it should be pruned and unrenderable.
    fireEvent.change(screen.getByLabelText("Agent Type"), {
      target: { value: "classifier" },
    });
    expect(screen.queryByText("MCP tools")).toBeNull();
  });
});
