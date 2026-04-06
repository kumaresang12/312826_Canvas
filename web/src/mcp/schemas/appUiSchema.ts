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
    { required: ["data"] },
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
      },
    },
  },

  additionalProperties: true,
} as const;
