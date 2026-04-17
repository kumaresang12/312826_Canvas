import { useCallback, useMemo, useState } from "react";

import Ajv, { type ValidateFunction } from "ajv";
import type { ErrorObject } from "ajv";

import type { McpFieldConfig, McpParsedContent } from "./useMcpParser";
import { getMcpFieldKey } from "../utils/fieldKey";

/** Derive a JSON Schema object from MCP field configs. */
function deriveSchema(fields: McpFieldConfig[]): object {
  const properties: Record<string, object> = {};
  const required: string[] = [];

  for (const field of fields) {
    if (field.type === "button") continue;
    const key = getMcpFieldKey(field);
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

  const { validator, compileError } = useMemo<{
    validator: ValidateFunction<unknown> | null;
    compileError: Error | null;
  }>(() => {
    if (!parsed)
      return { validator: null, compileError: null };
    const schema =
      (parsed.schema as object | undefined) ??
      (parsed.jsonSchema as object | undefined) ??
      deriveSchema(parsed.fields ?? []);
    try {
      // Fresh Ajv instance per schema compile — prevents cache accumulation
      // on the shared instance across component mounts.
      return {
        validator: new Ajv({ allErrors: true }).compile(schema),
        compileError: null,
      };
    } catch (err) {
      // Log compile errors so contract issues are visible in telemetry/console.
      // We intentionally fail-closed in `validate()` when a compile error exists.
      // Include some context to help diagnose which schema failed to compile.
      try {
        console.error("[MCP] schema compile error:", err, {
          schemaPreview: parsed.schema ?? parsed.jsonSchema,
        });
      } catch {
        // intentionally empty – console.error failure should not throw
      }
      return {
        validator: null,
        compileError: err instanceof Error ? err : new Error(String(err)),
      };
    }
  }, [parsed]);

  const validate = useCallback(
    (data: Record<string, unknown>): boolean => {
      // If schema failed to compile, fail closed and surface a generic form-level error.
      if (!validator) {
        if (compileError) {
          setFieldErrors({
            _form: "Form schema invalid: compiled schema failed (see console).",
          });
          return false;
        }
        // no schema provided/derived → allow submission (existing behavior)
        return true;
      }
      const isValid = validator(data) as boolean;
      if (!isValid) {
        console.warn(
          '[useMcpValidator] Validation failed.\nErrors:', JSON.stringify(validator.errors, null, 2),
          '\nData:', JSON.stringify(data),
        );
      }
      setFieldErrors(mapErrors(validator.errors));
      return isValid;
    },
    [validator, compileError],
  );

  const clearErrors = useCallback(() => setFieldErrors({}), []);

  return { validate, fieldErrors, clearErrors };
}
