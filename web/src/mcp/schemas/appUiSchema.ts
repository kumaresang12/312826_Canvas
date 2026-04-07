/**
 * APP_UI_SCHEMA – JSON Schema (draft-07) for the MCP App UI API payload.
 *
 * This is the FE/BE contract. Any JSON received from the API is validated
 * against this schema before the MCP components are allowed to render it.
 * A payload that fails validation is treated as malformed and rejected.
 *
 * Valid payload shapes:
 *  - inputForm: { uiKind:"inputForm", data:{ fields: FieldConfig[] } }
 *  - button:    { uiKind:"button",    data: ButtonConfig[] | Record<string,ButtonConfig> }
 *  - mixed:     responseType:"ui" is resolved by uiKind when present; treated as inputForm otherwise
 *  - legacy:    { fields: FieldConfig[] }  (no uiKind / data wrapper)
 */

// ---------------------------------------------------------------------------
// Sub-schemas – defined once and referenced below to avoid duplication.
// ---------------------------------------------------------------------------

/**
 * A single MCP form field item.
 * Button-type fields are exempt from the label/name requirement because they
 * carry their own label per button config; every other type must supply at
 * least one non-whitespace identifier so the renderer can derive a stable key.
 */
const FORM_FIELD_ITEM = {
  type: "object",
  required: ["type"],
  properties: {
    type: { type: "string", enum: ["text", "multiselect", "button"] },
    label: { type: "string" },
    name: { type: "string" },
    placeholder: { type: "string" },
    required: { type: "boolean" },
    data: { type: "array" }, // multiselect option list
    buttons: { type: "array" }, // pre-normalised button list
  },
  if: { properties: { type: { const: "button" } }, required: ["type"] },
  then: {},
  else: {
    anyOf: [
      {
        required: ["label"],
        properties: { label: { type: "string", minLength: 1, pattern: "\\S" } },
      },
      {
        required: ["name"],
        properties: { name: { type: "string", minLength: 1, pattern: "\\S" } },
      },
    ],
  },
};

/** data object shape for inputForm payloads: must contain a non-empty fields array. */
const INPUT_FORM_DATA = {
  type: "object",
  required: ["fields"],
  properties: {
    fields: {
      type: "array",
      minItems: 1,
      items: FORM_FIELD_ITEM,
    },
  },
};

/**
 * A single button config item used inside button-only payloads.
 * Both `value` and `Value` (capital-V) are allowed because some API responses
 * use the capitalised key.
 */
const BUTTON_ITEM = {
  type: "object",
  required: ["label", "action"],
  properties: {
    label: { type: "string", minLength: 1 },
    action: { type: "string", enum: ["invokeTool", "refresh"] },
    value: { type: "string" },
    Value: { type: "string" }, // capital-V variant from some API responses
  },
  additionalProperties: true,
};

/** data shape for button-only payloads: non-empty array or keyed object of button configs. */
const BUTTON_DATA = {
  anyOf: [
    { type: "array", minItems: 1, items: BUTTON_ITEM },
    { type: "object", minProperties: 1 },
  ],
};

// ---------------------------------------------------------------------------
// Root schema
// ---------------------------------------------------------------------------

export const APP_UI_SCHEMA = {
  $schema: "http://json-schema.org/draft-07/schema#",
  title: "MCP App UI Payload",
  type: "object",
  additionalProperties: true,

  // At least one recognised MCP discriminator key must be present.
  anyOf: [
    { required: ["uiKind"] },
    { required: ["responseType"] },
    { required: ["fields"] },
  ],

  properties: {
    /** Explicit UI variant discriminator — takes precedence over responseType. */
    uiKind: { type: "string", enum: ["inputForm", "button"] },
    /** Legacy discriminator; resolved by uiKind when both are present. */
    responseType: { type: "string" },
    /** Optional human-readable title for the form. */
    title: { type: "string" },
    /** Main payload container — shape is constrained per uiKind in allOf below. */
    data: {},
    /** Legacy top-level fields array (no data wrapper, no uiKind). */
    fields: {
      type: "array",
      items: FORM_FIELD_ITEM,
    },
  },

  allOf: [
    // ── inputForm ──────────────────────────────────────────────────────────
    // uiKind="inputForm" → data must contain a non-empty fields array.
    {
      if: {
        properties: { uiKind: { const: "inputForm" } },
        required: ["uiKind"],
      },
      then: { required: ["data"], properties: { data: INPUT_FORM_DATA } },
    },
    // ── button ─────────────────────────────────────────────────────────────
    // uiKind="button" → data must be a non-empty array or object of button configs.
    {
      if: { properties: { uiKind: { const: "button" } }, required: ["uiKind"] },
      then: { required: ["data"], properties: { data: BUTTON_DATA } },
    },
    // ── responseType="ui" fallback ─────────────────────────────────────────
    // When responseType="ui" is present WITHOUT an explicit uiKind,
    // treat the payload as inputForm (legacy behaviour).
    {
      if: {
        properties: { responseType: { const: "ui" } },
        required: ["responseType"],
        not: { required: ["uiKind"] },
      },
      then: { required: ["data"], properties: { data: INPUT_FORM_DATA } },
    },
  ],
} as const;
