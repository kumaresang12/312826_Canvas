import { useCallback, useMemo, useState } from "react";

import Ajv from "ajv";
import type { ErrorObject } from "ajv";

import type { McpFieldConfig, McpParsedContent } from "./useMcpParser";

/** Derive a JSON Schema object from MCP field configs. */
function deriveSchema(fields: McpFieldConfig[]): object {
  const properties: Record<string, object> = {};
  const required: string[] = [];

  for (const field of fields) {
    if (field.type === "button") continue;
    const key = field.label ?? field.name ?? "";
    if (!key) continue;

    if (field.type === "text") {
      properties[key] = (field as { required?: boolean }).required
        ? { type: "string", minLength: 1 }
        : { type: "string" };
    } else if (field.type === "multiselect") {
      properties[key] = { type: "array", items: { type: "string" } };
    }

    if ((field as { required?: boolean }).required === true) {
      required.push(key);
    }
  }

  return {
    type: "object",
    properties,
    ...(required.length > 0 ? { required } : {}),
    additionalProperties: true,
  };
}

/** Map AJV ErrorObject list → field-key-to-message record for inline display. */
function mapErrors(
  errors: ErrorObject[] | null | undefined,
): Record<string, string> {
  if (!errors) return {};
  const map: Record<string, string> = {};
  for (const err of errors) {
    // instancePath: "/FieldLabel" for value errors; "" for required errors
    const fieldFromPath = err.instancePath.replace(/^\//, "");
    const fieldFromRequired =
      (err.params as { missingProperty?: string }).missingProperty ?? "";
    const field = fieldFromPath || fieldFromRequired;
    if (field && !map[field]) {
      map[field] = err.message ?? "Invalid value";
    }
  }
  return map;
}

/**
 * Provides AJV-based validation for MCP forms.
 * Uses `parsed.schema` / `parsed.jsonSchema` if present in the API payload;
 * otherwise derives a schema from the field configs.
 *
 * Returns:
 * - `validate(data)` – returns true if valid; populates `fieldErrors` on failure
 * - `fieldErrors` – map of { [fieldKey]: errorMessage } for inline display
 * - `clearErrors` – reset errors (e.g. on form reset)
 */
export function useMcpValidator(parsed: McpParsedContent | null): {
  validate: (data: Record<string, unknown>) => boolean;
  fieldErrors: Record<string, string>;
  clearErrors: () => void;
} {
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const validator = useMemo(() => {
    if (!parsed) return null;
    const schema =
      (parsed.schema as object | undefined) ??
      (parsed.jsonSchema as object | undefined) ??
      deriveSchema(parsed.fields ?? []);
    try {
      // Fresh Ajv instance per schema compile — prevents cache accumulation
      // on the shared instance across component mounts.
      return new Ajv({ allErrors: true }).compile(schema);
    } catch {
      return null;
    }
  }, [parsed]);

  const validate = useCallback(
    (data: Record<string, unknown>): boolean => {
      if (!validator) return true; // no schema → allow submission
      const isValid = validator(data) as boolean;
      setFieldErrors(mapErrors(validator.errors));
      return isValid;
    },
    [validator],
  );

  const clearErrors = useCallback(() => setFieldErrors({}), []);

  return { validate, fieldErrors, clearErrors };
}
