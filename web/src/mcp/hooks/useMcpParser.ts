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
  data?:
    | Array<{
        label?: string;
        action?: string;
        value?: string;
        [key: string]: unknown;
      }>
    | Record<string, unknown>;
  buttons?: Array<{
    label?: string;
    action?: string;
    value?: string;
    [key: string]: unknown;
  }>;
  url?: string;
  src?: string;
  fileName?: string;
  fileType?: string;
  viewer?: "auto" | "office" | "google";
  height?: number;
  downloadUrl?: string;
  documents?: Array<{
    label?: string;
    url?: string;
    src?: string;
    fileName?: string;
    fileType?: string;
    viewer?: "auto" | "office" | "google";
    height?: number;
    downloadUrl?: string;
    [key: string]: unknown;
  }>;
  [key: string]: unknown;
}

type ButtonItem = {
  label?: string;
  action?: string;
  value?: string;
  Value?: string;
  "tool-name"?: string;
  [key: string]: unknown;
};

const OPTIONAL_FORM_FIELD_TYPES = new Set([
  "text",
  "password",
  "checkbox",
  "multiselect",
]);

/** FE always treats form input fields as optional, regardless of upstream required. */
function clearInputFieldRequired(field: McpFieldConfig): McpFieldConfig {
  if (!OPTIONAL_FORM_FIELD_TYPES.has(field.type)) return field;
  return { ...field, required: false };
}

function toButtonArray(data: unknown): ButtonItem[] {
  if (Array.isArray(data)) {
    return data.map((b) => ({
      label: (b as ButtonItem).label,
      action: (b as ButtonItem).action,
      value: (b as ButtonItem).value ?? (b as ButtonItem).Value,
      "tool-name": (b as ButtonItem)["tool-name"],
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
          "tool-name": b["tool-name"],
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

  if (uiKind === "mdRenderer") {
    const markdown =
      typeof (data as Record<string, unknown>)?.markdown === "string"
        ? ((data as Record<string, unknown>).markdown as string)
        : "";
    return { uiKind, fields: [], markdown, ...parsed };
  }

  if (uiKind === "videoRenderer") {
    const videos = Array.isArray((data as Record<string, unknown>)?.videos)
      ? ((data as Record<string, unknown>).videos as Array<{
          heading?: string;
          url: string;
        }>)
      : [];
    return { uiKind, fields: [], videos, ...parsed };
  }

  if (uiKind === "imageRenderer") {
    const images = Array.isArray((data as Record<string, unknown>)?.images)
      ? ((data as Record<string, unknown>).images as Array<{
          heading?: string;
          url: string;
          alt?: string;
        }>)
      : [];
    return { uiKind, fields: [], images, ...parsed };
  }

  // Canvas primitives — renderer reads `data` directly. Pass-through with fields=[].
  if (
    uiKind === "recordView" ||
    uiKind === "table" ||
    uiKind === "keyValueGrid" ||
    uiKind === "composite" ||
    uiKind === "quickActions" ||
    uiKind === "amsticketdetails"
  ) {
    return { uiKind, fields: [], ...parsed };
  }

  if (uiKind === "button" && data != null) {
    const buttons = toButtonArray(data);
    fields = buttons.length > 0 ? [{ type: "button", buttons }] : [];
  } else {
    const rawFields =
      (data as { fields?: McpFieldConfig[] } | undefined)?.fields ??
      (parsed.fields as McpFieldConfig[] | undefined);
    fields = Array.isArray(rawFields)
      ? rawFields.map((f: McpFieldConfig) => {
          if (f.type === "multiselect") {
            // Normalize options: may arrive via f.data (object array) or f.options (string[] or object array)
            let options: string[];
            if (Array.isArray(f.data) && f.data.length > 0) {
              options = (
                f.data as Array<{ value?: string; label?: string }>
              ).map((d) => d.label ?? d.value ?? "");
            } else if (Array.isArray(f.options)) {
              options = (
                f.options as Array<string | { value?: string; label?: string }>
              ).map((o) => {
                if (typeof o === "string") return o;
                return o.label ?? o.value ?? "";
              });
            } else {
              return clearInputFieldRequired(f);
            }
            return clearInputFieldRequired({ ...f, options });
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
            return clearInputFieldRequired({
              ...f,
              placeholder: (f as Record<string, unknown>)[
                "!placeholder"
              ] as string,
            });
          }
          return clearInputFieldRequired(f);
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
      // Log validation errors to help diagnose failing tests.
      console.warn(
        "[MCP] API payload failed app_ui schema validation:",
        _validateApiPayload.errors,
      );
      return null;
    }
    return normalizeApiPayload(parsed as unknown as Record<string, unknown>);
  } catch {
    return null;
  }
}

/** True when parsed payload is suitable for {@link McpRenderer} (same bar as live mcp-ui stream). */
export function isHydratedMcpAssistantPayload(content: string): boolean {
  const parsed = parseMcpMessageContent(content);
  if (!parsed) return false;
  const ui = parsed.uiKind;
  if (
    ui === "inputForm" ||
    ui === "button" ||
    ui === "mdRenderer" ||
    ui === "recordView" ||
    ui === "table" ||
    ui === "keyValueGrid" ||
    ui === "composite" ||
    ui === "quickActions" ||
    ui === "amsticketdetails"
  ) {
    return true;
  }
  return Array.isArray(parsed.fields) && parsed.fields.length > 0;
}

export function useMcpParser(
  content: string | undefined,
): McpParsedContent | null {
  return useMemo(() => parseMcpMessageContent(content), [content]);
}
