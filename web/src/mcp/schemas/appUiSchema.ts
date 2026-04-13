export const APP_UI_SCHEMA = {
  $schema: "http://json-schema.org/draft-07/schema#",
  title: "MCP App UI Payload",
  type: "object",
  additionalProperties: true,

  // At least one valid discriminator
  required: ["uiKind"],
  properties: {
    uiKind: { type: "string", enum: ["inputForm", "button"] },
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
        type: { type: "string", enum: ["text", "multiselect", "select", "button"] },
        label: { type: "string", minLength: 1, pattern: "\\S" },
        name: { type: "string", minLength: 1, pattern: "\\S" },
        placeholder: { type: "string" },
        required: { type: "boolean" },

        data: {
          type: "array",
          items: {
            type: "object",
            required: ["label"],
            properties: {
              label: { type: "string", minLength: 1 },
              value: { type: "string" },
            },
            additionalProperties: true,
          },
        },
        // Allow a simple options array (label/value) used by some producers
        options: {
          type: "array",
          items: {
              type: "object",
              required: ["label"],
              properties: {
                label: { type: "string", minLength: 1 },
                value: { type: "string" },
              },
              additionalProperties: true,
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
        action: { type: "string", enum: ["invokeTool", "refresh"] },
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
  },

  allOf: [
    // inputForm
    {
      if: { properties: { uiKind: { const: "inputForm" } } },
      then: {
        anyOf: [{ required: ["data"] }, { required: ["fields"] }],
        properties: {
          data: { $ref: "#/$defs/inputFormData" },
          fields: {
            type: "array",
            items: { $ref: "#/$defs/formField" },
          },
        },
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
