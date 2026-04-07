import React from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi, describe, it, expect } from "vitest";

// Mock the runtime config alias the app uses so imports that reference
// '@/config/runtime' do not cause Vite to fail when importing app modules.
vi.mock("@/config/runtime", () => ({
  getConfig: () => undefined,
  getRequiredConfig: (_: string) => "",
}));

vi.mock("../../api/session-api", () => ({
  API_BASE_URL: "",
}));

vi.mock("../../auth/authUtils", () => ({
  getAccessToken: () => "test-token",
}));

vi.mock("../../events/chatEvents", () => ({
  emitAssistantThinkingStart: vi.fn(),
  emitAssistantThinkingStop: vi.fn(),
}));

describe("MCP validation and rendering", () => {
  it("parses a demo payload and normalizes fields", async () => {
    const { parseMcpMessageContent } = await import("../hooks/useMcpParser");

    const content = JSON.stringify({
      responseType: "ui",
      uiKind: "inputForm",
      title: "HDFC Demo",
      data: {
        fields: [
          {
            type: "multiselect",
            label:
              "Great context so far — what's the primary goal for this journey?",
            data: [
              { value: "0", label: "Cost reduction" },
              { value: "1", label: "Improved user experience" },
            ],
          },
          {
            type: "text",
            label: "Additional Details",
            placeholder: "Add details",
            required: false,
          },
        ],
      },
    });

    const parsed = parseMcpMessageContent(content);
    expect(parsed).not.toBeNull();
    expect(parsed!.fields).toHaveLength(2);
    expect(parsed!.fields![0].type).toBe("multiselect");
    expect(parsed!.fields![1].type).toBe("text");
  });

  it("falls back to non-empty name when label is blank", async () => {
    const [{ parseMcpMessageContent }, { getMcpFieldKey }] = await Promise.all([
      import("../hooks/useMcpParser"),
      import("../utils/fieldKey"),
    ]);

    expect(getMcpFieldKey({ label: "   ", name: "Version" })).toBe("Version");

    const parsed = parseMcpMessageContent(
      JSON.stringify({
        responseType: "ui",
        uiKind: "inputForm",
        data: {
          fields: [
            { type: "text", label: "   ", name: "Version", required: true },
          ],
        },
      }),
    );

    expect(parsed).not.toBeNull();
    expect(parsed!.fields).toHaveLength(1);
    expect(getMcpFieldKey(parsed!.fields![0])).toBe("Version");
  });

  it("rejects fields when both label and name are blank", async () => {
    const { parseMcpMessageContent } = await import("../hooks/useMcpParser");

    const parsed = parseMcpMessageContent(
      JSON.stringify({
        responseType: "ui",
        uiKind: "inputForm",
        data: {
          fields: [{ type: "text", label: "   ", name: "   " }],
        },
      }),
    );

    expect(parsed).toBeNull();
  });

  it("useMcpValidator validates form data and reports field-level errors", async () => {
    const { useMcpValidator } = await import("../hooks/useMcpValidator");

    // Harness component to exercise the hook
    function Harness({ parsed }: { parsed: any }) {
      const { validate, fieldErrors } = useMcpValidator(parsed);
      const [lastValid, setLastValid] = React.useState<string>("null");
      return (
        <div>
          <button onClick={() => setLastValid(String(validate({})))}>
            validate-empty
          </button>
          <button
            onClick={() => setLastValid(String(validate({ Title: "X" })))}
          >
            validate-title
          </button>
          <button
            onClick={() =>
              setLastValid(String(validate({ Title: "X", Version: "1.0" })))
            }
          >
            validate-both
          </button>
          <div data-testid="errors">{JSON.stringify(fieldErrors)}</div>
          <div data-testid="lastValid">{lastValid}</div>
        </div>
      );
    }

    const parsed = {
      fields: [
        { type: "text", label: "Title", required: true },
        { type: "text", label: "Version", required: true },
      ],
    } as any;

    render(<Harness parsed={parsed} />);
    const user = userEvent.setup();

    // validate-empty -> should be invalid and set errors for required properties
    await user.click(screen.getByRole("button", { name: "validate-empty" }));
    expect(screen.getByTestId("errors").textContent || "").toMatch(
      /Version|Title/i,
    );

    // validate-title -> still invalid (Version missing)
    await user.click(screen.getByRole("button", { name: "validate-title" }));
    expect(screen.getByTestId("errors").textContent || "").toMatch(/Version/i);

    // validate-both -> valid
    await user.click(screen.getByRole("button", { name: "validate-both" }));
    expect(screen.getByTestId("lastValid").textContent).toBe("true");
  });

  it("McpRenderer blocks invalid submit, shows inline error, then submits when valid", async () => {
    const [{ McpRenderer }, { CustomMessageProvider }] = await Promise.all([
      import("../components/McpRenderer"),
      import("../../contexts/CustomMessageContext"),
    ]);

    const content = JSON.stringify({
      responseType: "ui",
      uiKind: "inputForm",
      data: {
        fields: [
          { type: "text", label: "Title", required: true },
          { type: "text", label: "Version", required: true },
        ],
      },
    });

    const response = { type: "MCP_UI", content } as any;
    const onConfirmSubmit = vi.fn();
    const user = userEvent.setup();

    render(
      <CustomMessageProvider postCustomMessage={async () => {}}>
        <McpRenderer response={response} onConfirmSubmit={onConfirmSubmit} />
      </CustomMessageProvider>,
    );

    await user.type(screen.getByLabelText("Title"), "HDFC");
    const continueButton = await screen.findByRole("button", {
      name: "Continue",
    });

    await user.click(continueButton);
    expect(onConfirmSubmit).not.toHaveBeenCalled();
    expect(screen.getByText(/must have required property/i)).toBeTruthy();

    await user.type(screen.getByLabelText("Version"), "1.0");
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(onConfirmSubmit).toHaveBeenCalledTimes(1);
    expect(onConfirmSubmit).toHaveBeenCalledWith("Title: HDFC\nVersion: 1.0");
  });
});
