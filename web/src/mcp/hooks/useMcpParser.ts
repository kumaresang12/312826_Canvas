import { useMemo } from "react";

import Ajv from "ajv";

import { APP_UI_SCHEMA } from "../schemas/appUiSchema";

const _ajv = new Ajv({ allErrors: true });
/** Pre-compiled validator for the MCP App UI API payload contract. */
const _validateApiPayload = _ajv.compile(APP_UI_SCHEMA);

export interface McpParsedContent {
  uiKind?: string;
  fields?: McpFieldConfig[];
  [key: string]: unknown;
}

export interface McpFieldConfig {
  type: string;
  label?: string;
  name?: string;
  options?: string[];
  action?: string;
  /** API may send !placeholder for text fields */
  placeholder?: string;
  /** Button field may have data = array of { label, action, value } */
  data?: Array<{
    label?: string;
    action?: string;
    value?: string;
    [key: string]: unknown;
  }>;
  [key: string]: unknown;
}

type ButtonItem = {
  label?: string;
  action?: string;
  value?: string;
  Value?: string;
  [key: string]: unknown;
};

function toButtonArray(data: unknown): ButtonItem[] {
  if (Array.isArray(data)) {
    return data.map((b) => ({
      label: (b as ButtonItem).label,
      action: (b as ButtonItem).action,
      value: (b as ButtonItem).value ?? (b as ButtonItem).Value,
    }));
  }
  if (data !== null && typeof data === "object") {
    const values = Object.values(data);
    if (
      values.length > 0 &&
      values.some(
        (v) =>
          v &&
          typeof v === "object" &&
          ("label" in (v as object) || "action" in (v as object)),
      )
    ) {
      return values
        .filter((v): v is ButtonItem => v != null && typeof v === "object")
        .map((b) => ({
          label: b.label,
          action: b.action,
          value: b.value ?? b.Value,
        }));
    }
  }
  return [];
}

/** API shape: data.fields, or uiKind "button" with data = array/object of button configs */
function normalizeApiPayload(
  parsed: Record<string, unknown>,
): McpParsedContent {
  const uiKind =
    (parsed.uiKind as string) ??
    (parsed.responseType === "ui" ? "inputForm" : undefined);
  const data = parsed.data;

  let fields: McpFieldConfig[];

  if (uiKind === "button" && data != null) {
    const buttons = toButtonArray(data);
    fields = buttons.length > 0 ? [{ type: "button", buttons }] : [];
  } else {
    const rawFields =
      (data as { fields?: McpFieldConfig[] } | undefined)?.fields ??
      (parsed.fields as McpFieldConfig[] | undefined);
    fields = Array.isArray(rawFields)
      ? rawFields.map((f: McpFieldConfig) => {
          if (f.type === "multiselect" && Array.isArray(f.data)) {
            const options = (
              f.data as Array<{ value?: string; label?: string }>
            ).map((d) => d.label ?? d.value ?? "");
            return { ...f, options };
          }
          if (f.type === "button" && Array.isArray(f.data)) {
            const buttons = (
              f.data as Array<{
                label?: string;
                action?: string;
                value?: string;
                Value?: string;
              }>
            ).map((b) => ({
              label: b.label,
              action: b.action,
              value: b.value ?? b.Value,
            }));
            return { ...f, buttons };
          }
          if (
            f.type === "text" &&
            (f as Record<string, unknown>)["!placeholder"] != null
          ) {
            return {
              ...f,
              placeholder: (f as Record<string, unknown>)[
                "!placeholder"
              ] as string,
            };
          }
          return f;
        })
      : [];
  }

  return {
    uiKind,
    fields,
    ...parsed,
  };
}

/**
 * Safely parse MCP message content (stringified JSON).
 * Validates the raw payload against APP_UI_SCHEMA before normalising.
 * Returns normalized McpParsedContent or null when the content is absent,
 * unparseable, or fails schema validation.
 */
export function parseMcpMessageContent(
  content: string | undefined,
): McpParsedContent | null {
  if (content == null || typeof content !== "string" || content.trim() === "") {
    return null;
  }
  try {
    const parsed = JSON.parse(content.trim()) as unknown;
    if (parsed === null || typeof parsed !== "object") {
      return null;
    }
    // Validate the raw API payload against the app_ui schema before trusting it.
    const isValidPayload = _validateApiPayload(parsed);
    if (!isValidPayload) {
      // Avoid noisy test output when running under Vitest / NODE_ENV=test.
      const isTestEnv =
        typeof process !== "undefined" &&
        process.env &&
        (process.env.NODE_ENV === "test" || process.env.VITEST === "true");
      if (import.meta.env.DEV && !isTestEnv) {
        // eslint-disable-next-line no-console
        console.warn(
          "[MCP] API payload failed app_ui schema validation:",
          _validateApiPayload.errors,
        );
      }
      return null;
    }
    return normalizeApiPayload(parsed as Record<string, unknown>);
  } catch {
    return null;
  }
}

/** True when parsed payload is suitable for {@link McpRenderer} (same bar as live mcp-ui stream). */
export function isHydratedMcpAssistantPayload(content: string): boolean {
  const parsed = parseMcpMessageContent(content);
  if (!parsed) return false;
  const ui = parsed.uiKind;
  if (ui === "inputForm" || ui === "button") return true;
  return Array.isArray(parsed.fields) && parsed.fields.length > 0;
}

export function useMcpParser(
  content: string | undefined,
): McpParsedContent | null {
  return useMemo(() => parseMcpMessageContent(content), [content]);
}
