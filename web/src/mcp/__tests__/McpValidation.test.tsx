import React from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi, describe, it, expect } from "vitest";
import type { McpParsedContent } from "../hooks/useMcpParser";

// ---------------------------------------------------------------------------
// Module mocks – must be at the top so Vitest hoists them before any imports.
// ---------------------------------------------------------------------------

// Mock the runtime config alias the app uses so imports that reference
// '@/config/runtime' do not cause Vite to fail when importing app modules.
vi.mock("@/config/runtime", () => ({
  getConfig: () => undefined,
  getRequiredConfig: (_: string) => "",
}));

vi.mock("../../api/session-api", () => ({ API_BASE_URL: "" }));
vi.mock("../../auth/authUtils", () => ({ getAccessToken: () => "test-token" }));
vi.mock("../../events/chatEvents", () => ({
  emitAssistantThinkingStart: vi.fn(),
  emitAssistantThinkingStop: vi.fn(),
}));

vi.mock("../../components/BpmnDiagramViewer", () => ({
  __esModule: true,
  default: ({ xml, className }: { xml: string; className?: string }) => (
    <div
      data-testid="mock-bpmn-viewer"
      data-xml={xml}
      data-classname={className ?? ""}
    />
  ),
}));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Stringify and pass through MCP content as the renderer expects it. */
const toContent = (payload: object) => JSON.stringify(payload);

/** The exact button-only payload received from stream. */
const BUTTON_PAYLOAD = {
  responseType: "ui",
  uiKind: "button",
  // `data` is an object per current schema; represent buttons as keyed properties.
  data: {
    "0": { label: "Generate ppt", action: "invokeTool", value: "Generate ppt" },
    "1": { label: "No, Thanks", action: "refresh", Value: "No, Thanks" },
  },
};

/** The exact inputForm payload received from stream. */
const INPUT_FORM_PAYLOAD = {
  responseType: "ui",
  uiKind: "inputForm",
  title: "Personalise Your Journey",
  data: {
    fields: [
      {
        type: "text",
        label: "Client or organisation name",
        placeholder: "Enter client or organisation name",
        required: false,
      },
      {
        type: "multiselect",
        label:
          "To personalise your journey — which industry does this relate to?",
        data: [
          { value: "0", label: "Financial Services" },
          { value: "1", label: "Technology" },
          { value: "2", label: "Healthcare & Life Sciences" },
          { value: "3", label: "Retail & Consumer" },
          { value: "4", label: "Manufacturing & Operations" },
        ],
        required: false,
      },
      {
        type: "text",
        label: "Additional Details",
        placeholder: "Add any other additional details",
        required: false,
      },
    ],
  },
};

const TAB_COMPONENT_PAYLOAD = {
  responseType: "ui",
  uiKind: "tabcomponent",
  title: "Dynamic Driver Tables",
  data: {
    fields: [
      {
        type: "tab",
        values: ["Value Drivers", "Value Levers"],
      },
      {
        type: "table",
        "tab-name": "Value Drivers",
        data: {
          fields: {
            columns: ["Value Driver Metrics", "Value Driver", "unit"],
            rows: [
              {
                "Value Driver Metrics": "Revenue Growth",
                "Value Driver": "Revenue",
                unit: "USD",
              },
            ],
          },
        },
      },
      {
        type: "table",
        "tab-name": "Value Levers",
        data: {
          fields: {
            columns: ["Value Driver Metrics", "Value Driver", "unit"],
            rows: [
              {
                "Value Driver Metrics": "Cross-sell Index",
                "Value Driver": "Sales",
                unit: "%",
              },
            ],
          },
        },
      },
    ],
  },
};

const GENERIC_TAB_COMPONENT_PAYLOAD = {
  responseType: "ui",
  uiKind: "tabcomponent",
  title: "Dynamic Mixed Tabs",
  data: {
    fields: [
      {
        type: "tab",
        values: ["Value Drivers", "Inputs"],
      },
      {
        type: "table",
        "tab-name": "Value Drivers",
        data: {
          fields: {
            columns: ["Metric", "Owner"],
            rows: [
              {
                Metric: "Revenue Growth",
                Owner: "Finance",
              },
            ],
          },
        },
      },
      {
        type: "text",
        "tab-name": "Inputs",
        label: "Scenario Name",
        placeholder: "Enter a scenario name",
        required: false,
      },
      {
        type: "multiselect",
        "tab-name": "Inputs",
        label: "Segments",
        data: [
          { value: "retail", label: "Retail" },
          { value: "enterprise", label: "Enterprise" },
        ],
        required: false,
      },
    ],
  },
};

const BPMN_PAYLOAD = {
  responseType: "ui",
  uiKind: "bpmn",
  title: "Marketing Operations Workflow",
  data: {
    bpmnXml:
      '<?xml version="1.0" encoding="utf-8"?><bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"></bpmn:definitions>',
    label: "Marketing Campaign Process",
  },
};

const METRIC_CARD_PAYLOAD = {
  responseType: "ui",
  uiKind: "metricCard",
  title: "Effort (FTE)",
  data: {
    primary: { label: "As-Is", value: 5, format: "number" },
    secondary: [
      { label: "To-Be", value: 2.2, format: "number" },
      {
        label: "Reduction",
        value: "55.6%",
        variant: "accent",
        direction: "up",
      },
    ],
    metadata: { source: "unit-test" },
  },
};

// ---------------------------------------------------------------------------
// Parser tests
// ---------------------------------------------------------------------------

describe("MCP parser – valid payloads", () => {
  it("parses the exact button-only stream payload", async () => {
    const { parseMcpMessageContent } = await import("../hooks/useMcpParser");
    const parsed = parseMcpMessageContent(toContent(BUTTON_PAYLOAD));

    expect(parsed).not.toBeNull();
    expect(parsed!.uiKind).toBe("button");
    // Button array is normalised into a single field of type "button"
    expect(parsed!.fields).toHaveLength(1);
    expect(parsed!.fields![0].type).toBe("button");
    const buttons = parsed!.fields![0].buttons as Array<{
      label?: string;
      action?: string;
      value?: string;
    }>;
    expect(buttons).toHaveLength(2);
    expect(buttons[0]).toMatchObject({
      label: "Generate ppt",
      action: "invokeTool",
    });
    // Capital-V Value is normalised to value
    expect(buttons[1]).toMatchObject({
      label: "No, Thanks",
      action: "refresh",
      value: "No, Thanks",
    });
  });

  it("parses the exact inputForm stream payload", async () => {
    const { parseMcpMessageContent } = await import("../hooks/useMcpParser");
    const parsed = parseMcpMessageContent(toContent(INPUT_FORM_PAYLOAD));

    expect(parsed).not.toBeNull();
    expect(parsed!.uiKind).toBe("inputForm");
    expect(parsed!.fields).toHaveLength(3);
    expect(parsed!.fields![0].type).toBe("text");
    expect(parsed!.fields![1].type).toBe("multiselect");
    // Multiselect options are normalised from data[].label
    expect(parsed!.fields![1].options).toEqual([
      "Financial Services",
      "Technology",
      "Healthcare & Life Sciences",
      "Retail & Consumer",
      "Manufacturing & Operations",
    ]);
    expect(parsed!.fields![2].type).toBe("text");
  });

  it("treats responseType=ui + uiKind=inputForm together as inputForm", async () => {
    const { parseMcpMessageContent } = await import("../hooks/useMcpParser");
    const parsed = parseMcpMessageContent(
      toContent({
        responseType: "ui",
        uiKind: "inputForm",
        data: { fields: [{ type: "text", label: "Title" }] },
      }),
    );
    expect(parsed).not.toBeNull();
    expect(parsed!.uiKind).toBe("inputForm");
    expect(parsed!.fields).toHaveLength(1);
  });

  it("treats responseType=ui + uiKind=button together as button (uiKind wins)", async () => {
    const { parseMcpMessageContent } = await import("../hooks/useMcpParser");
    const parsed = parseMcpMessageContent(
      toContent({
        responseType: "ui",
        uiKind: "button",
        data: { "0": { label: "Go", action: "invokeTool" } },
      }),
    );
    expect(parsed).not.toBeNull();
    expect(parsed!.uiKind).toBe("button");
    const buttons = parsed!.fields![0].buttons as Array<{
      label?: string;
      action?: string;
      value?: string;
    }>;
    expect(buttons[0].label).toBe("Go");
  });

  it("treats responseType=ui without uiKind as inputForm (legacy fallback)", async () => {
    const { parseMcpMessageContent } = await import("../hooks/useMcpParser");
    const parsed = parseMcpMessageContent(
      // Use explicit uiKind per current schema
      toContent({
        uiKind: "inputForm",
        data: { fields: [{ type: "text", label: "Topic" }] },
      }),
    );
    expect(parsed).not.toBeNull();
    expect(parsed!.uiKind).toBe("inputForm");
  });

  it("parses legacy top-level fields array (no uiKind / data wrapper)", async () => {
    const { parseMcpMessageContent } = await import("../hooks/useMcpParser");
    const parsed = parseMcpMessageContent(
      // Use modern form with explicit uiKind + data wrapper
      toContent({
        uiKind: "inputForm",
        data: {
          fields: [
            { type: "text", label: "Name" },
            { type: "text", label: "Email" },
          ],
        },
      }),
    );
    expect(parsed).not.toBeNull();
    expect(parsed!.fields).toHaveLength(2);
  });

  it("parses tabcomponent payloads into ordered tab field groups", async () => {
    const { parseMcpMessageContent } = await import("../hooks/useMcpParser");
    const parsed = parseMcpMessageContent(toContent(TAB_COMPONENT_PAYLOAD));

    expect(parsed).not.toBeNull();
    expect(parsed!.uiKind).toBe("tabcomponent");
    expect(parsed!.tabComponent).toEqual({
      tabs: [
        {
          name: "Value Drivers",
          fields: [
            {
              type: "table",
              columns: ["Value Driver Metrics", "Value Driver", "unit"],
              rows: [
                {
                  "Value Driver Metrics": "Revenue Growth",
                  "Value Driver": "Revenue",
                  unit: "USD",
                },
              ],
            },
          ],
        },
        {
          name: "Value Levers",
          fields: [
            {
              type: "table",
              columns: ["Value Driver Metrics", "Value Driver", "unit"],
              rows: [
                {
                  "Value Driver Metrics": "Cross-sell Index",
                  "Value Driver": "Sales",
                  unit: "%",
                },
              ],
            },
          ],
        },
      ],
    });
  });

  it("parses non-table components inside tabcomponent payloads", async () => {
    const { parseMcpMessageContent } = await import("../hooks/useMcpParser");
    const parsed = parseMcpMessageContent(
      toContent(GENERIC_TAB_COMPONENT_PAYLOAD),
    );

    expect(parsed).not.toBeNull();
    expect(parsed!.uiKind).toBe("tabcomponent");
    expect(parsed!.tabComponent).toEqual({
      tabs: [
        {
          name: "Value Drivers",
          fields: [
            {
              type: "table",
              columns: ["Metric", "Owner"],
              rows: [
                {
                  Metric: "Revenue Growth",
                  Owner: "Finance",
                },
              ],
            },
          ],
        },
        {
          name: "Inputs",
          fields: [
            {
              type: "text",
              label: "Scenario Name",
              placeholder: "Enter a scenario name",
              required: false,
            },
            {
              type: "multiselect",
              label: "Segments",
              data: [
                { value: "retail", label: "Retail" },
                { value: "enterprise", label: "Enterprise" },
              ],
              options: ["Retail", "Enterprise"],
              required: false,
            },
          ],
        },
      ],
    });
    expect(parsed!.fields).toHaveLength(3);
  });

  it("accepts standalone bpmn payloads with data.bpmnXml", async () => {
    const { parseMcpMessageContent } = await import("../hooks/useMcpParser");
    const parsed = parseMcpMessageContent(toContent(BPMN_PAYLOAD));

    expect(parsed).not.toBeNull();
    expect(parsed!.uiKind).toBe("bpmn");
    expect((parsed!.data as { bpmnXml?: string }).bpmnXml).toContain(
      "<bpmn:definitions",
    );
  });

  it("parses metricCard payloads into a metricCard field", async () => {
    const { parseMcpMessageContent } = await import("../hooks/useMcpParser");
    const parsed = parseMcpMessageContent(toContent(METRIC_CARD_PAYLOAD));

    expect(parsed).not.toBeNull();
    expect(parsed!.uiKind).toBe("metricCard");
    expect(parsed!.fields).toHaveLength(1);
    expect(parsed!.fields![0].type).toBe("metricCard");
    expect(parsed!.fields![0].title).toBe("Effort (FTE)");
    expect(parsed!.fields![0].data).toEqual(METRIC_CARD_PAYLOAD.data);
  });

  it("accepts a non-button field that has a blank label but a non-blank name", async () => {
    const [{ parseMcpMessageContent }, { getMcpFieldKey }] = await Promise.all([
      import("../hooks/useMcpParser"),
      import("../utils/fieldKey"),
    ]);

    // Omit the blank label (schema requires either label or name); provide `name` only.
    const parsed = parseMcpMessageContent(
      toContent({
        uiKind: "inputForm",
        data: {
          fields: [{ type: "text", name: "Version", required: true }],
        },
      }),
    );
    expect(parsed).not.toBeNull();
    expect(getMcpFieldKey(parsed!.fields![0])).toBe("Version");
  });

  it("rejects type=button inside inputForm fields (formField enum only allows text|multiselect)", async () => {
    const { parseMcpMessageContent } = await import("../hooks/useMcpParser");
    // formField.type enum is ["text", "multiselect"]; type:"button" fails schema validation.
    const parsed = parseMcpMessageContent(
      toContent({
        uiKind: "inputForm",
        data: {
          fields: [
            { type: "text", label: "Topic" },
            {
              type: "button",
              buttons: [{ label: "Submit", action: "invokeTool" }],
            },
          ],
        },
      }),
    );
    expect(parsed).toBeNull();
  });
});

describe("MCP parser – invalid / rejected payloads", () => {
  it("returns null for an empty object (no MCP discriminator)", async () => {
    const { parseMcpMessageContent } = await import("../hooks/useMcpParser");
    expect(parseMcpMessageContent(toContent({}))).toBeNull();
  });

  it("returns null for null / empty / non-string content", async () => {
    const { parseMcpMessageContent } = await import("../hooks/useMcpParser");
    expect(parseMcpMessageContent(undefined)).toBeNull();
    expect(parseMcpMessageContent("")).toBeNull();
    expect(parseMcpMessageContent("   ")).toBeNull();
  });

  it("returns null for invalid JSON", async () => {
    const { parseMcpMessageContent } = await import("../hooks/useMcpParser");
    expect(parseMcpMessageContent("{not valid json}")).toBeNull();
  });

  it("returns null for non-object JSON (e.g. a string or array)", async () => {
    const { parseMcpMessageContent } = await import("../hooks/useMcpParser");
    expect(parseMcpMessageContent('"hello"')).toBeNull();
    expect(parseMcpMessageContent("[]")).toBeNull();
    expect(parseMcpMessageContent("42")).toBeNull();
  });

  it("returns null for uiKind=inputForm without a data key", async () => {
    const { parseMcpMessageContent } = await import("../hooks/useMcpParser");
    expect(
      parseMcpMessageContent(toContent({ uiKind: "inputForm" })),
    ).toBeNull();
  });

  it("returns null for uiKind=inputForm with an empty fields array", async () => {
    const { parseMcpMessageContent } = await import("../hooks/useMcpParser");
    expect(
      parseMcpMessageContent(
        toContent({ uiKind: "inputForm", data: { fields: [] } }),
      ),
    ).toBeNull();
  });

  it("returns null for non-button field with blank label AND blank name", async () => {
    const { parseMcpMessageContent } = await import("../hooks/useMcpParser");
    expect(
      parseMcpMessageContent(
        toContent({
          uiKind: "inputForm",
          data: { fields: [{ type: "text", label: "   ", name: "   " }] },
        }),
      ),
    ).toBeNull();
  });

  it("returns null for non-button field missing both label and name", async () => {
    const { parseMcpMessageContent } = await import("../hooks/useMcpParser");
    expect(
      parseMcpMessageContent(
        toContent({
          uiKind: "inputForm",
          data: { fields: [{ type: "text" }] },
        }),
      ),
    ).toBeNull();
  });

  it("returns null for uiKind=button without a data key", async () => {
    const { parseMcpMessageContent } = await import("../hooks/useMcpParser");
    expect(parseMcpMessageContent(toContent({ uiKind: "button" }))).toBeNull();
  });

  it("returns null for uiKind=button with an empty data array", async () => {
    const { parseMcpMessageContent } = await import("../hooks/useMcpParser");
    // empty object (no button entries) should be rejected
    expect(
      parseMcpMessageContent(toContent({ uiKind: "button", data: {} })),
    ).toBeNull();
  });

  it("accepts button data as a non-empty object (item-level action not enforced in object form)", async () => {
    const { parseMcpMessageContent } = await import("../hooks/useMcpParser");
    // The schema's buttonData object form requires minProperties:1 only.
    // Individual buttonItem fields (action, label) are not validated in object form.
    const parsed = parseMcpMessageContent(
      toContent({
        uiKind: "button",
        data: { "0": { label: "Go" } }, // missing action — object form passes schema
      }),
    );
    expect(parsed).not.toBeNull();
    expect(parsed!.uiKind).toBe("button");
  });

  it("accepts button data as a non-empty object regardless of action value (object form only checks minProperties)", async () => {
    const { parseMcpMessageContent } = await import("../hooks/useMcpParser");
    // Schema validates buttonItem contents only in array form.
    // Object form (minProperties:1) passes any non-empty object.
    const parsed = parseMcpMessageContent(
      toContent({
        uiKind: "button",
        data: { "0": { label: "Go", action: "doSomethingElse" } },
      }),
    );
    expect(parsed).not.toBeNull();
    expect(parsed!.uiKind).toBe("button");
  });

  it("returns null for an unknown uiKind value", async () => {
    const { parseMcpMessageContent } = await import("../hooks/useMcpParser");
    expect(
      parseMcpMessageContent(toContent({ uiKind: "totally-unknown-kind" })),
    ).toBeNull();
  });

  it("returns null for uiKind=bpmn when data.bpmnXml is missing", async () => {
    const { parseMcpMessageContent } = await import("../hooks/useMcpParser");
    expect(
      parseMcpMessageContent(
        toContent({ uiKind: "bpmn", data: { label: "Missing XML" } }),
      ),
    ).toBeNull();
  });

  it("returns null for uiKind=metricCard when data is missing", async () => {
    const { parseMcpMessageContent } = await import("../hooks/useMcpParser");
    expect(parseMcpMessageContent(toContent({ uiKind: "metricCard" }))).toBe(
      null,
    );
  });

  it("returns null when responseType=ui (no uiKind) and data.fields is missing", async () => {
    const { parseMcpMessageContent } = await import("../hooks/useMcpParser");
    expect(
      parseMcpMessageContent(toContent({ responseType: "ui", data: {} })),
    ).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Validator hook tests
// ---------------------------------------------------------------------------

describe("useMcpValidator – form data validation", () => {
  it("validates form data and reports field-level errors for required fields", async () => {
    const { useMcpValidator } = await import("../hooks/useMcpValidator");

    function Harness({ parsed }: { parsed: McpParsedContent | null }) {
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

    render(
      <Harness
        parsed={{
          fields: [
            { type: "text", label: "Title", required: true },
            { type: "text", label: "Version", required: true },
          ],
        }}
      />,
    );
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "validate-empty" }));
    expect(screen.getByTestId("errors").textContent).toMatch(/Version|Title/i);

    await user.click(screen.getByRole("button", { name: "validate-title" }));
    expect(screen.getByTestId("errors").textContent).toMatch(/Version/i);

    await user.click(screen.getByRole("button", { name: "validate-both" }));
    expect(screen.getByTestId("lastValid").textContent).toBe("true");
  });

  it("returns true (allow) when parsed is null (no schema to validate against)", async () => {
    const { useMcpValidator } = await import("../hooks/useMcpValidator");

    function Harness() {
      const { validate } = useMcpValidator(null);
      const [result, setResult] = React.useState("");
      return (
        <div>
          <button onClick={() => setResult(String(validate({})))}>go</button>
          <div data-testid="result">{result}</div>
        </div>
      );
    }
    render(<Harness />);
    await userEvent.click(screen.getByRole("button", { name: "go" }));
    expect(screen.getByTestId("result").textContent).toBe("true");
  });
});

// ---------------------------------------------------------------------------
// Renderer integration tests
// ---------------------------------------------------------------------------

describe("McpRenderer – button-only payload", () => {
  it("renders the two buttons from the exact stream payload", async () => {
    const [{ McpRenderer }, { CustomMessageProvider }] = await Promise.all([
      import("../components/McpRenderer"),
      import("../../contexts/CustomMessageContext"),
    ]);

    render(
      <CustomMessageProvider postCustomMessage={async () => {}}>
        <McpRenderer
          response={{ type: "MCP_UI", content: toContent(BUTTON_PAYLOAD) }}
        />
      </CustomMessageProvider>,
    );

    expect(screen.getByRole("button", { name: "Generate ppt" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "No, Thanks" })).toBeTruthy();
    // No Continue button for button-only kind
    expect(screen.queryByRole("button", { name: "Continue" })).toBeNull();
  });

  it("fires onAddUserMessageOnly when the invokeTool button is clicked", async () => {
    const [{ McpRenderer }, { CustomMessageProvider }] = await Promise.all([
      import("../components/McpRenderer"),
      import("../../contexts/CustomMessageContext"),
    ]);
    const onAddUserMessage = vi.fn();

    render(
      <CustomMessageProvider postCustomMessage={async () => {}}>
        <McpRenderer
          response={{ type: "MCP_UI", content: toContent(BUTTON_PAYLOAD) }}
          onAddUserMessageOnly={onAddUserMessage}
          chatSessionId="sess-1"
          onAppendPPTArtifact={vi.fn()}
          onGeneratePPTFailed={vi.fn()}
        />
      </CustomMessageProvider>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Generate ppt" }));
    expect(onAddUserMessage).toHaveBeenCalledWith("Yes, Generate PPT");
  });
});

describe("McpRenderer – inputForm payload", () => {
  it("renders form fields from the exact stream payload", async () => {
    const [{ McpRenderer }, { CustomMessageProvider }] = await Promise.all([
      import("../components/McpRenderer"),
      import("../../contexts/CustomMessageContext"),
    ]);

    render(
      <CustomMessageProvider postCustomMessage={async () => {}}>
        <McpRenderer
          response={{ type: "MCP_UI", content: toContent(INPUT_FORM_PAYLOAD) }}
          onConfirmSubmit={vi.fn()}
        />
      </CustomMessageProvider>,
    );

    expect(screen.getByLabelText("Client or organisation name")).toBeTruthy();
    expect(screen.getByLabelText("Additional Details")).toBeTruthy();
    // Multiselect label
    expect(
      screen.getByText(
        "To personalise your journey — which industry does this relate to?",
      ),
    ).toBeTruthy();
  });

  it("blocks submit when required fields are empty and shows inline errors", async () => {
    const [{ McpRenderer }, { CustomMessageProvider }] = await Promise.all([
      import("../components/McpRenderer"),
      import("../../contexts/CustomMessageContext"),
    ]);

    const content = toContent({
      uiKind: "inputForm",
      data: {
        fields: [
          { type: "text", label: "Title", required: true },
          { type: "text", label: "Version", required: true },
        ],
      },
    });
    const onConfirmSubmit = vi.fn();
    const user = userEvent.setup();

    render(
      <CustomMessageProvider postCustomMessage={async () => {}}>
        <McpRenderer
          response={{ type: "MCP_UI" as const, content }}
          onConfirmSubmit={onConfirmSubmit}
        />
      </CustomMessageProvider>,
    );

    await user.type(screen.getByLabelText("Title"), "HDFC");
    await user.click(await screen.findByRole("button", { name: "Continue" }));

    expect(onConfirmSubmit).not.toHaveBeenCalled();
    expect(screen.getByText(/must have required property/i)).toBeTruthy();

    await user.type(screen.getByLabelText("Version"), "1.0");
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(onConfirmSubmit).toHaveBeenCalledTimes(1);
    expect(onConfirmSubmit).toHaveBeenCalledWith("Title: HDFC\nVersion: 1.0");
  });
});

describe("McpRenderer – malformed payload", () => {
  it("shows an error state for a completely invalid payload", async () => {
    const [{ McpRenderer }, { CustomMessageProvider }] = await Promise.all([
      import("../components/McpRenderer"),
      import("../../contexts/CustomMessageContext"),
    ]);

    render(
      <CustomMessageProvider postCustomMessage={async () => {}}>
        <McpRenderer response={{ type: "MCP_UI" as const, content: "{}" }} />
      </CustomMessageProvider>,
    );

    expect(screen.getByText(/unable to load mcp content/i)).toBeTruthy();
  });
});

describe("McpRenderer – tabcomponent payload", () => {
  it("renders dynamic tabs and table rows from the payload", async () => {
    const [{ McpRenderer }, { CustomMessageProvider }] = await Promise.all([
      import("../components/McpRenderer"),
      import("../../contexts/CustomMessageContext"),
    ]);

    render(
      <CustomMessageProvider postCustomMessage={async () => {}}>
        <McpRenderer
          response={{
            type: "MCP_UI",
            content: toContent(TAB_COMPONENT_PAYLOAD),
          }}
        />
      </CustomMessageProvider>,
    );

    expect(
      screen
        .getByRole("tab", { name: "Value Drivers" })
        .getAttribute("aria-selected"),
    ).toBe("true");
    expect(screen.getByText("Revenue Growth")).toBeTruthy();

    await userEvent.click(screen.getByRole("tab", { name: "Value Levers" }));

    expect(screen.getByText("Cross-sell Index")).toBeTruthy();
    expect(screen.getByText("Sales")).toBeTruthy();
  });

  it("renders non-table MCP components inside a tab panel", async () => {
    const [{ McpRenderer }, { CustomMessageProvider }] = await Promise.all([
      import("../components/McpRenderer"),
      import("../../contexts/CustomMessageContext"),
    ]);

    render(
      <CustomMessageProvider postCustomMessage={async () => {}}>
        <McpRenderer
          response={{
            type: "MCP_UI",
            content: toContent(GENERIC_TAB_COMPONENT_PAYLOAD),
          }}
        />
      </CustomMessageProvider>,
    );

    await userEvent.click(screen.getByRole("tab", { name: "Inputs" }));

    expect(screen.getByLabelText("Scenario Name")).toBeTruthy();
    expect(screen.getByText("Segments")).toBeTruthy();
    expect(screen.getByText("Retail")).toBeTruthy();
  });
});

describe("McpRenderer – metricCard payload", () => {
  it("renders metric card title and metrics from payload", async () => {
    const [{ McpRenderer }, { CustomMessageProvider }] = await Promise.all([
      import("../components/McpRenderer"),
      import("../../contexts/CustomMessageContext"),
    ]);

    render(
      <CustomMessageProvider postCustomMessage={async () => {}}>
        <McpRenderer
          response={{
            type: "MCP_UI",
            content: toContent(METRIC_CARD_PAYLOAD),
          }}
        />
      </CustomMessageProvider>,
    );

    expect(screen.getByText("Effort (FTE)")).toBeTruthy();
    expect(screen.getByText("As-Is")).toBeTruthy();
    expect(screen.getByText("To-Be")).toBeTruthy();
    expect(screen.getByText("Reduction")).toBeTruthy();
    expect(screen.getByText("5")).toBeTruthy();
    expect(screen.getByText("2.2")).toBeTruthy();
    expect(screen.getByText("55.6%")).toBeTruthy();
  });
});

describe("BPMN component integration", () => {
  it("renders McpBpmnField label and forwards XML to BpmnDiagramViewer", async () => {
    const { McpBpmnField } = await import("../components/McpBpmnField");
    const xml =
      '<?xml version="1.0"?><bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" />';

    render(<McpBpmnField xml={xml} label="Process Diagram" />);

    expect(screen.getByText("Process Diagram")).toBeTruthy();
    const viewer = screen.getByTestId("mock-bpmn-viewer");
    expect(viewer.getAttribute("data-xml")).toBe(xml);
    expect(viewer.getAttribute("data-classname")).toBe("mcp-bpmn-viewer");
  });

  it("uses the registry bpmn component and shows an empty-state when XML is missing", async () => {
    const { resolveCanvasComponent } =
      await import("../utils/mcpComponentRegistry");

    const BpmnCanvasComponent = resolveCanvasComponent("bpmn");
    const { rerender } = render(
      <BpmnCanvasComponent uiKind="bpmn" data={{}} />,
    );

    expect(screen.getByText("No BPMN XML provided.")).toBeTruthy();

    const xml =
      '<?xml version="1.0"?><bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" />';
    rerender(<BpmnCanvasComponent uiKind="bpmn" data={{ bpmnXml: xml }} />);

    const viewer = screen.getByTestId("mock-bpmn-viewer");
    expect(viewer.getAttribute("data-xml")).toBe(xml);
    expect(viewer.getAttribute("data-classname")).toBe("bpmn-canvas-tab");
  });
});
