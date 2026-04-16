export const APP_UI_SCHEMA = {
  $schema: "http://json-schema.org/draft-07/schema#",
  title: "MCP App UI Payload",
  type: "object",
  additionalProperties: true,

  // At least one valid discriminator
  required: ["uiKind"],
  properties: {
    uiKind: {
      type: "string",
      enum: [
        // chat-rendered (small components)
        "inputForm",
        "button",
        "text",
        "multiselect",
        "dropdown",
        "checkbox",
        "checkboxAccordion",
        "card",
        "metricCard",
        "form",
        "select",
        "radio",
        // canvas-rendered (large/visualisation components)
        "bpmn",
        "tabcomponent",
        "dashboard",
        "table",
        "graph",
        "diagram",
        "chart",
        "metricsTable",
        "carousel",
        "valueDriversFlow",
        "heatmap",
        "timeline",
        "kanban",
        "treemap",
        "sankey",
        "flowchart",
        "matrix",
        "scoreboard",
        "focus-area",
      ],
    },
    responseType: { type: "string" },
    title: { type: "string" },

    // data can be object (inputForm) or array (button); shape constrained per uiKind in allOf
    data: { anyOf: [{ type: "object" }, { type: "array" }] },

    // legacy support
    fields: {
      type: "array",
      items: { $ref: "#/$defs/formField" },
    },
  },

  $defs: {
    // 🔹 Reusable field schema
    formField: {
      type: "object",
      required: ["type"],
      properties: {
        type: {
          type: "string",
          enum: [
            "text",
            "multiselect",
            "button",
            "card",
            "select",
            "carousel",
            "checkboxAccordion",
            "metricsTable",
            "metricCard",
            "bpmn",
          ],
        },
        label: { type: "string", minLength: 1, pattern: "\\S" },
        name: { type: "string", minLength: 1, pattern: "\\S" },
        title: { type: "string" },
        placeholder: { type: "string" },
        required: { type: "boolean" },
        bpmnXml: { type: "string", minLength: 1 },

        data: {
          type: "array",
          items: {
            type: "object",
            required: ["label"],
            properties: {
              label: { type: "string", minLength: 1 },
              value: { type: "string" },
            },
            additionalProperties: false,
          },
        },
      },

      // ✅ no duplication here now
      anyOf: [{ required: ["label"] }, { required: ["name"] }],
    },

    // 🔹 Input form structure
    inputFormData: {
      type: "object",
      required: ["fields"],
      properties: {
        fields: {
          type: "array",
          minItems: 1,
          items: { $ref: "#/$defs/formField" },
        },
      },
    },

    // 🔹 Button item
    buttonItem: {
      type: "object",
      required: ["label", "action"],
      properties: {
        label: { type: "string", minLength: 1 },
        action: {
          type: "string",
          enum: [
            "invokeTool",
            "refresh",
            "view",
            "continue",
            "select",
            "download",
            "generatePpt",
          ],
        },
        value: { type: "string" },
        Value: { type: "string" },
        "tool-name": { type: "string" },
      },
      additionalProperties: true,
    },

    // 🔹 Button data
    buttonData: {
      anyOf: [
        {
          type: "array",
          minItems: 1,
          items: { $ref: "#/$defs/buttonItem" },
        },
        {
          type: "object",
          minProperties: 1,
        },
      ],
    },

    // 🔹 Tab component fields
    tabComponentField: {
      anyOf: [
        {
          type: "object",
          required: ["type", "values"],
          properties: {
            type: { const: "tab" },
            values: {
              type: "array",
              minItems: 1,
              items: { type: "string", minLength: 1 },
            },
          },
          additionalProperties: true,
        },
        {
          type: "object",
          required: ["type", "tab-name", "data"],
          properties: {
            type: { const: "table" },
            "tab-name": { type: "string", minLength: 1 },
            data: {
              type: "object",
              required: ["fields"],
              properties: {
                fields: {
                  type: "object",
                  required: ["columns", "rows"],
                  properties: {
                    columns: {
                      type: "array",
                      minItems: 1,
                      items: { type: "string", minLength: 1 },
                    },
                    rows: {
                      type: "array",
                      items: {
                        type: "object",
                        additionalProperties: true,
                      },
                    },
                  },
                  additionalProperties: false,
                },
              },
              additionalProperties: false,
            },
          },
          additionalProperties: true,
        },
        {
          type: "object",
          required: ["type", "tab-name"],
          properties: {
            type: { const: "bpmn" },
            "tab-name": { type: "string", minLength: 1 },
            label: { type: "string" },
            bpmnXml: { type: "string", minLength: 1 },
          },
          additionalProperties: true,
        },
        {
          type: "object",
          required: ["type", "tab-name"],
          properties: {
            type: { type: "string", minLength: 1 },
            "tab-name": { type: "string", minLength: 1 },
          },
          additionalProperties: true,
        },
      ],
    },

    // 🔹 Tab component payload
    tabComponentData: {
      type: "object",
      required: ["fields"],
      properties: {
        fields: {
          type: "array",
          minItems: 2,
          items: { $ref: "#/$defs/tabComponentField" },
        },
      },
      additionalProperties: true,
    },

    // 🔹 Metric value (for metricCard)
    metricValue: {
      type: "object",
      required: ["value"],
      properties: {
        label: { type: "string", minLength: 1 },
        value: { anyOf: [{ type: "string" }, { type: "number" }] },
        subtext: { type: "string" },
        variant: {
          type: "string",
          enum: ["primary", "secondary", "accent"],
        },
        format: {
          type: "string",
          enum: ["default", "percentage", "currency", "number"],
        },
      },
      additionalProperties: true,
    },

    // 🔹 MetricCard data
    metricCardData: {
      type: "object",
      properties: {
        primary: { $ref: "#/$defs/metricValue" },
        secondary: {
          type: "array",
          items: { $ref: "#/$defs/metricValue" },
        },
        metadata: {
          type: "object",
          additionalProperties: true,
        },
      },
      additionalProperties: true,
    },

    // 🔹 BPMN diagram data
    bpmnData: {
      type: "object",
      required: ["bpmnXml"],
      properties: {
        bpmnXml: { type: "string", minLength: 1 },
        label: { type: "string" },
      },
      additionalProperties: true,
    },
  },

  allOf: [
    // inputForm
    {
      if: { properties: { uiKind: { const: "inputForm" } } },
      then: {
        required: ["data"],
        properties: { data: { $ref: "#/$defs/inputFormData" } },
      },
    },

    // button
    {
      if: { properties: { uiKind: { const: "button" } } },
      then: {
        required: ["data"],
        properties: { data: { $ref: "#/$defs/buttonData" } },
      },
    },

    // canvas uiKinds — permissive: data may be any object or array
    {
      if: {
        properties: {
          uiKind: {
            enum: [
              "dashboard",
              "table",
              "graph",
              "diagram",
              "chart",
              "metricsTable",
              "carousel",
              "valueDriversFlow",
              "heatmap",
              "timeline",
              "kanban",
              "treemap",
              "sankey",
              "flowchart",
              "matrix",
              "scoreboard",
            ],
          },
        },
      },
      then: {},
    },

    // chat uiKinds beyond inputForm/button — permissive passthrough
    {
      if: {
        properties: {
          uiKind: {
            enum: [
              "text",
              "multiselect",
              "dropdown",
              "checkbox",
              "checkboxAccordion",
              "card",
              "metricCard",
              "form",
              "select",
              "radio",
            ],
          },
        },
      },
      then: {},
    },

    // tabcomponent
    {
      if: { properties: { uiKind: { const: "tabcomponent" } } },
      then: {
        required: ["data"],
        properties: { data: { $ref: "#/$defs/tabComponentData" } },
      },
    },

    // metricCard
    {
      if: { properties: { uiKind: { const: "metricCard" } } },
      then: {
        required: ["data"],
        properties: { data: { $ref: "#/$defs/metricCardData" } },
      },
    },

    // bpmn
    {
      if: { properties: { uiKind: { const: "bpmn" } } },
      then: {
        anyOf: [
          {
            required: ["data"],
            properties: { data: { $ref: "#/$defs/bpmnData" } },
          },
          {
            required: ["bpmnXml"],
            properties: { bpmnXml: { type: "string", minLength: 1 } },
          },
        ],
      },
    },

    // fallback (legacy)
    {
      if: {
        properties: { responseType: { const: "ui" } },
        not: { required: ["uiKind"] },
      },
      then: {
        required: ["data"],
        properties: { data: { $ref: "#/$defs/inputFormData" } },
      },
    },
  ],
} as const;
