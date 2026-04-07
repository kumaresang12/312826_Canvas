/**
 * APP_UI_SCHEMA – JSON Schema (draft-07) for the MCP App UI API payload.
 *
 * This is the FE/BE contract. Any JSON received from the API is validated
 * against this schema before the MCP components are allowed to render it.
 * A payload that fails validation is treated as malformed and rejected.
 *
 * Valid payload shapes:
 *  - inputForm: object with uiKind="inputForm" (or responseType="ui") + data.fields
 *  - button-only: object with uiKind="button" + data (array or object of button configs)
 *  - legacy: object with a top-level "fields" array (no uiKind)
 */
export const APP_UI_SCHEMA = {
  $schema: "http://json-schema.org/draft-07/schema#",
  title: "MCP App UI Payload",
  type: "object",

  // At least one recognisable MCP key must be present.
  anyOf: [
    { required: ["uiKind"] },
    { required: ["responseType"] },
    { required: ["fields"] },
  ],

  properties: {
    /** Explicit UI variant discriminator. */
    uiKind: {
      type: "string",
      enum: ["inputForm", "button"],
    },

    /** Legacy discriminator (responseType="ui" is treated as inputForm). */
    responseType: { type: "string" },

    /**
     * Main payload container.
     * - inputForm: { fields: FieldConfig[] }
     * - button:    Array<ButtonConfig> | Record<string, ButtonConfig>
     */
    data: {
      if: { type: "object", required: ["fields"] },
      then: {
        type: "object",
        properties: {
          fields: {
            type: "array",
            items: {
              type: "object",
              required: ["type"],
              properties: {
                type: {
                  type: "string",
                  enum: ["text", "multiselect", "button"],
                },
                label: { type: "string" },
                name: { type: "string" },
              },
              if: {
                properties: { type: { const: "button" } },
                required: ["type"],
              },
              then: {},
              else: {
                anyOf: [
                  {
                    required: ["label"],
                    properties: {
                      label: { type: "string", minLength: 1, pattern: "\\S" },
                    },
                  },
                  {
                    required: ["name"],
                    properties: {
                      name: { type: "string", minLength: 1, pattern: "\\S" },
                    },
                  },
                ],
              },
            },
          },
        },
      },
      // If data is not a fields-object it can be a button array or map – no further constraints.
    },

    /** Legacy top-level fields array (no data wrapper). */
    fields: {
      type: "array",
      items: {
        type: "object",
        required: ["type"],
        properties: {
          type: {
            type: "string",
            enum: ["text", "multiselect", "button"],
          },
          label: { type: "string" },
          name: { type: "string" },
        },
        if: {
          properties: { type: { const: "button" } },
          required: ["type"],
        },
        then: {},
        else: {
          anyOf: [
            {
              required: ["label"],
              properties: {
                label: { type: "string", minLength: 1, pattern: "\\S" },
              },
            },
            {
              required: ["name"],
              properties: {
                name: { type: "string", minLength: 1, pattern: "\\S" },
              },
            },
          ],
        },
      },
    },
  },
  /**
   * Link `uiKind` / `responseType` to the expected `data` shape.
   * - `inputForm` (or `responseType: "ui"`) -> `data` must be an object with `fields` array
   * - `button` -> `data` must be object or array (button configs)
   */
  allOf: [
    {
      if: {
        properties: { uiKind: { const: "inputForm" } },
        required: ["uiKind"],
      },
      then: {
        properties: {
          data: {
            type: "object",
            required: ["fields"],
            properties: {
              fields: {
                type: "array",
                items: {
                  type: "object",
                  required: ["type"],
                  properties: {
                    type: {
                      type: "string",
                      enum: ["text", "multiselect", "button"],
                    },
                    label: { type: "string" },
                    name: { type: "string" },
                  },
                  if: {
                    properties: { type: { const: "button" } },
                    required: ["type"],
                  },
                  then: {},
                  else: {
                    anyOf: [
                      {
                        required: ["label"],
                        properties: {
                          label: {
                            type: "string",
                            minLength: 1,
                            pattern: "\\S",
                          },
                        },
                      },
                      {
                        required: ["name"],
                        properties: {
                          name: {
                            type: "string",
                            minLength: 1,
                            pattern: "\\S",
                          },
                        },
                      },
                    ],
                  },
                },
              },
            },
          },
        },
        required: ["data"],
      },
    },
    {
      if: { properties: { uiKind: { const: "button" } }, required: ["uiKind"] },
      then: {
        properties: {
          data: { anyOf: [{ type: "array" }, { type: "object" }] },
        },
        required: ["data"],
      },
    },
    {
      if: {
        properties: { responseType: { const: "ui" } },
        required: ["responseType"],
        not: { required: ["uiKind"] },
      },
      then: {
        properties: {
          data: {
            type: "object",
            required: ["fields"],
            properties: {
              fields: {
                type: "array",
                items: {
                  type: "object",
                  required: ["type"],
                  anyOf: [
                    {
                      required: ["label"],
                      properties: { label: { type: "string", pattern: "\\S" } },
                    },
                    {
                      required: ["name"],
                      properties: { name: { type: "string", pattern: "\\S" } },
                    },
                  ],
                  properties: {
                    type: {
                      type: "string",
                      enum: ["text", "multiselect", "button"],
                    },
                    label: { type: "string" },
                    name: { type: "string" },
                  },
                },
              },
            },
          },
        },
        required: ["data"],
      },
    },
  ],

  additionalProperties: true,
} as const;
