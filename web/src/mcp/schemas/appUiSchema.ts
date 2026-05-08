export const APP_UI_SCHEMA = {
  $schema: "http://json-schema.org/draft-07/schema#",
  title: "MCP App UI Payload",
  type: "object",
  additionalProperties: true,

  // At least one valid discriminator
  required: ["uiKind"],
  properties: {
    uiKind: { type: "string", enum: ["inputForm", "button", "mdRenderer", "videoRenderer", "imageRenderer"] },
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
          enum: ["text", "multiselect", "documentViewer", "document"],
        },
        label: { type: "string", minLength: 1, pattern: "\\S" },
        name: { type: "string", minLength: 1, pattern: "\\S" },
        placeholder: { type: "string" },
        required: { type: "boolean" },
        url: { type: "string", minLength: 1 },
        src: { type: "string", minLength: 1 },
        fileName: { type: "string" },
        fileType: { type: "string" },
        viewer: { type: "string", enum: ["auto", "office", "google"] },
        height: { type: "number", minimum: 240 },
        downloadUrl: { type: "string", minLength: 1 },
        documents: {
          type: "array",
          minItems: 1,
          items: {
            type: "object",
            properties: {
              label: { type: "string" },
              url: { type: "string", minLength: 1 },
              src: { type: "string", minLength: 1 },
              fileName: { type: "string" },
              fileType: { type: "string" },
              viewer: {
                type: "string",
                enum: ["auto", "office", "google"],
              },
              height: { type: "number", minimum: 240 },
              downloadUrl: { type: "string", minLength: 1 },
            },
            anyOf: [{ required: ["url"] }, { required: ["src"] }],
            additionalProperties: true,
          },
        },

        data: {
          anyOf: [
            {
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
            {
              type: "object",
              additionalProperties: true,
            },
          ],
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

    // 🔹 Video item
    videoItem: {
      type: "object",
      required: ["url"],
      properties: {
        heading: { type: "string" },
        url: { type: "string", minLength: 1 },
      },
      additionalProperties: false,
    },

    // 🔹 Video data
    videoData: {
      type: "object",
      required: ["videos"],
      properties: {
        videos: {
          type: "array",
          minItems: 1,
          items: { $ref: "#/$defs/videoItem" },
        },
      },
    },

    // 🔹 Image item
    imageItem: {
      type: "object",
      required: ["url"],
      properties: {
        heading: { type: "string" },
        url: { type: "string", minLength: 1 },
        alt: { type: "string" },
      },
      additionalProperties: false,
    },

    // 🔹 Image data
    imageData: {
      type: "object",
      required: ["images"],
      properties: {
        images: {
          type: "array",
          minItems: 1,
          items: { $ref: "#/$defs/imageItem" },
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

    // video renderer
    {
      if: { properties: { uiKind: { const: "videoRenderer" } } },
      then: {
        required: ["data"],
        properties: { data: { $ref: "#/$defs/videoData" } },
      },
    },

    // image renderer
    {
      if: { properties: { uiKind: { const: "imageRenderer" } } },
      then: {
        required: ["data"],
        properties: { data: { $ref: "#/$defs/imageData" } },
      },
    },

    // form (markdown display)
    {
      if: { properties: { uiKind: { const: "mdRenderer" } } },
      then: {
        required: ["data"],
        properties: {
          data: {
            type: "object",
            required: ["markdown"],
            properties: { markdown: { type: "string" } },
          },
        },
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
