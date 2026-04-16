import { useMemo } from "react";

import Ajv from "ajv";

import { APP_UI_SCHEMA } from "../schemas/appUiSchema";

const _ajv = new Ajv({ allErrors: true });
/** Pre-compiled validator for the MCP App UI API payload contract. */
const _validateApiPayload = _ajv.compile(APP_UI_SCHEMA);

export interface McpParsedContent {
  uiKind?: string;
  fields?: McpFieldConfig[];
  tabComponent?: McpTabComponentData;
  [key: string]: unknown;
}

export interface McpTabComponentTab {
  name: string;
  fields: McpFieldConfig[];
}

export interface McpTabComponentData {
  tabs: McpTabComponentTab[];
}

export interface McpFieldConfig {
  type: string;
  label?: string;
  name?: string;
  options?: string[];
  action?: string;
  /** API may send !placeholder for text fields */
  placeholder?: string;
  /** Field data can be either button items or metric card content. */
  data?:
    | Array<{
        label?: string;
        action?: string;
        value?: string;
        [key: string]: unknown;
      }>
    | {
        primary?: {
          label?: string;
          value: string | number;
          subtext?: string;
          variant?: string;
          format?: string;
          [key: string]: unknown;
        };
        secondary?: Array<{
          label?: string;
          value: string | number;
          subtext?: string;
          variant?: string;
          format?: string;
          [key: string]: unknown;
        }>;
        metadata?: Record<string, unknown>;
        [key: string]: unknown;
      };
  /** Card field: body description */
  description?: string;
  /** Card field: image URL */
  imageUrl?: string;
  /** Card field: image alt text */
  imageAlt?: string;
  /** Card field: array of tag / chip labels */
  tags?: string[];
  /** Card field: action buttons */
  actions?: Array<{
    label: string;
    action?: string;
    value?: string;
    variant?: string;
  }>;
  /** Card field: selected state */
  selected?: boolean;
  /** CheckboxAccordion field: options with nested children */
  accordionOptions?: Array<{
    label: string;
    children?: Array<{ category: string; items: string[] }>;
  }>;
  /** Carousel field: slides with nested value levers & processes */
  carouselSlides?: Array<{
    label: string;
    children?: Array<{ category: string; items: string[] }>;
  }>;
  /** MetricsTable field: rows of value driver metrics with sliders / dropdowns */
  metricsRows?: Array<{
    metric: string;
    valueDriver: string;
    unitOptions?: string[];
    unit?: string;
    trendOptions?: string[];
    trend?: string;
    asIfValue?: number;
    ambitionValue?: number;
  }>;
  /** Generic read-only table field */
  columns?: string[];
  rows?: Array<Record<string, unknown>>;
  /** MetricCard field: title for the card */
  title?: string;
  /** BPMN field: XML string containing BPMN 2.0 diagram */
  bpmnXml?: string;
  [key: string]: unknown;
}

type TabComponentField =
  | {
      type: "tab";
      values?: string[];
      [key: string]: unknown;
    }
  | {
      type: string;
      "tab-name"?: string;
      label?: string;
      name?: string;
      data?: unknown;
      [key: string]: unknown;
    };

type TabularFieldData = {
  fields?: {
    columns?: string[];
    rows?: Array<Record<string, unknown>>;
  };
};

type ButtonItem = {
  label?: string;
  action?: string;
  value?: string;
  Value?: string;
  "tool-name"?: string;
  [key: string]: unknown;
};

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
    // Handle { fields: [...] } structure
    const dataObj = data as Record<string, unknown>;
    if (Array.isArray(dataObj.fields)) {
      return (dataObj.fields as ButtonItem[]).map((b) => ({
        label: b.label,
        action: b.action,
        value: b.value ?? b.Value,
      }));
    }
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

function normalizeFieldConfig(field: McpFieldConfig): McpFieldConfig {
  if (field.type === "multiselect" && Array.isArray(field.data)) {
    const options = (
      field.data as Array<{ value?: string; label?: string }>
    ).map((item) => item.label ?? item.value ?? "");
    return { ...field, options };
  }

  if (field.type === "button" && Array.isArray(field.data)) {
    const buttons = (
      field.data as Array<{
        label?: string;
        action?: string;
        value?: string;
        Value?: string;
      }>
    ).map((item) => ({
      label: item.label,
      action: item.action,
      value: item.value ?? item.Value,
    }));
    return { ...field, buttons };
  }

  if (
    field.type === "text" &&
    (field as Record<string, unknown>)["!placeholder"] != null
  ) {
    return {
      ...field,
      placeholder: (field as Record<string, unknown>)["!placeholder"] as string,
    };
  }

  return field;
}

/** API shape: data.fields, or uiKind "button" with data = array/object of button configs */
function normalizeTabComponentData(
  data: unknown,
): McpTabComponentData | undefined {
  if (data == null || typeof data !== "object") return undefined;

  const rawFields = (data as { fields?: TabComponentField[] }).fields;
  if (!Array.isArray(rawFields) || rawFields.length === 0) return undefined;

  const tabField = rawFields.find((field) => field.type === "tab") as
    | Extract<TabComponentField, { type: "tab" }>
    | undefined;

  const tabFields = rawFields.filter((field) => field.type !== "tab");
  const fieldsByTab = new Map<string, McpFieldConfig[]>();

  tabFields.forEach((field) => {
    const tabName =
      typeof field["tab-name"] === "string" ? field["tab-name"].trim() : "";
    if (!tabName) return;

    let normalizedField: McpFieldConfig | null = null;

    if (field.type === "table") {
      const tableData = (field.data ?? {}) as TabularFieldData;
      const columns = Array.isArray(tableData.fields?.columns)
        ? tableData.fields.columns.filter(
            (column: unknown): column is string =>
              typeof column === "string" && column.trim().length > 0,
          )
        : [];
      const rows = Array.isArray(tableData.fields?.rows)
        ? tableData.fields.rows.filter(
            (row: unknown): row is Record<string, unknown> =>
              row != null && typeof row === "object",
          )
        : [];

      if (columns.length === 0) return;

      normalizedField = {
        type: "table",
        label: typeof field.label === "string" ? field.label : undefined,
        name: typeof field.name === "string" ? field.name : undefined,
        columns,
        rows,
      };
    } else {
      const { ["tab-name"]: _tabName, ...fieldWithoutTabName } = field;
      normalizedField = normalizeFieldConfig(
        fieldWithoutTabName as McpFieldConfig,
      );
    }

    if (!normalizedField) return;

    const existingFields = fieldsByTab.get(tabName) ?? [];
    existingFields.push(normalizedField);
    fieldsByTab.set(tabName, existingFields);
  });

  const tabs = Array.isArray(tabField?.values)
    ? tabField.values.filter(
        (value): value is string =>
          typeof value === "string" && value.trim().length > 0,
      )
    : [];

  const normalizedTabs =
    tabs.length > 0 ? tabs : Array.from(fieldsByTab.keys());
  if (normalizedTabs.length === 0) return undefined;

  return {
    tabs: normalizedTabs.map((tabName) => ({
      name: tabName,
      fields: fieldsByTab.get(tabName) ?? [],
    })),
  };
}

function normalizeApiPayload(
  parsed: Record<string, unknown>,
): McpParsedContent {
  const uiKind =
    (parsed.uiKind as string) ??
    (parsed.responseType === "ui" ? "inputForm" : undefined);
  const data = parsed.data;

  let fields: McpFieldConfig[];
  let tabComponent: McpTabComponentData | undefined;

  if (uiKind === "button" && data != null) {
    const buttons = toButtonArray(data);
    fields = buttons.length > 0 ? [{ type: "button", buttons }] : [];
  } else if (uiKind === "metricCard" && data != null) {
    // MetricCard uiKind: wrap data as a single field
    fields = [
      {
        type: "metricCard",
        title: parsed.title as string | undefined,
        data: data as McpFieldConfig["data"],
      },
    ];
  } else if (uiKind === "tabcomponent" && data != null) {
    tabComponent = normalizeTabComponentData(data);
    fields = tabComponent?.tabs.flatMap((tab) => tab.fields) ?? [];
  } else if (uiKind === "card" && data != null) {
    // Card uiKind: data may be an array of card objects, or { fields: [...] } with card entries.
    if (Array.isArray(data)) {
      // Each element becomes its own card field
      fields = (data as Record<string, unknown>[]).map((item) => ({
        type: "card",
        label: (item.label ?? item.title ?? item.name) as string | undefined,
        description: item.description as string | undefined,
        imageUrl: item.imageUrl as string | undefined,
        imageAlt: item.imageAlt as string | undefined,
        tags: Array.isArray(item.tags) ? (item.tags as string[]) : [],
        actions: Array.isArray(item.actions)
          ? (item.actions as McpFieldConfig["actions"])
          : [],
        selected: Boolean(item.selected),
      }));
    } else {
      // data.fields array – each card field passes through
      const rawFields =
        (data as { fields?: McpFieldConfig[] }).fields ??
        (parsed.fields as McpFieldConfig[] | undefined);
      fields = Array.isArray(rawFields)
        ? rawFields.map((f) => ({ ...f, type: f.type ?? "card" }))
        : [];
    }
  } else {
    const rawFields =
      (data as { fields?: McpFieldConfig[] } | undefined)?.fields ??
      (parsed.fields as McpFieldConfig[] | undefined);
    fields = Array.isArray(rawFields)
      ? rawFields.map((f: McpFieldConfig) => normalizeFieldConfig(f))
      : [];
  }

  return {
    uiKind,
    fields,
    tabComponent,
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
    ui === "card" ||
    ui === "metricCard" ||
    ui === "tabcomponent"
  )
    return true;
  return Array.isArray(parsed.fields) && parsed.fields.length > 0;
}

export function useMcpParser(
  content: string | undefined,
): McpParsedContent | null {
  return useMemo(() => parseMcpMessageContent(content), [content]);
}
