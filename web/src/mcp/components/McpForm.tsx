import React, { useCallback, useEffect, useState } from "react";

import type { McpFieldConfig } from "../hooks/useMcpParser";
import { getMcpFieldKey } from "../utils/fieldKey";

import { McpButton } from "./McpButton";
import { McpCard } from "./McpCard";
import type { McpCardAction } from "./McpCard";
import { McpCarousel } from "./McpCarousel";
import type { CarouselSlide } from "./McpCarousel";
import { McpDataTable } from "./McpDataTable";
import { McpFieldFallback } from "./McpFieldFallback";
import { McpMetricsTable } from "./McpMetricsTable";
import type { MetricsRow } from "./McpMetricsTable";
import { McpInput } from "./McpInput";
import { McpMultiSelect } from "./McpMultiSelect";
import { McpMetricCard } from "./McpMetricCard";
import type { MetricValue } from "./McpMetricCard";
import { McpBpmnField } from "./McpBpmnField";

export interface McpFormConfig {
  fields?: McpFieldConfig[];
}

export interface McpFormProps {
  config: McpFormConfig;
  /** Notify parent of formData changes so Confirm CTA (outside form) can use latest values */
  onFormDataChange?: (formData: Record<string, unknown>) => void;
  /** Called when a button with action=invokeTool is clicked */
  onButtonInvoke?: (toolName?: string) => void;
  /** Called when a button with action=refresh ("No, Thanks") is clicked; value sent to APIs */
  onButtonRefresh?: (value: string) => void;
  /** Called when a card action button is clicked (e.g. "View", "Dismiss") */
  onCardAction?: (action: string, cardTitle: string, value?: string) => void;
  /** Called when a button with action=view/continue is clicked; triggers MCP UI flow */
  onButtonViewAction?: (label: string, value?: string) => void;
  /** Called when a button with action=select is clicked (e.g. workbench selection) */
  onButtonSelect?: (value?: string, label?: string) => void;
  /** Inline field-level validation errors keyed by field label */
  fieldErrors?: Record<string, string>;
}

type FieldRenderContext = {
  formData: Record<string, unknown>;
  onChange: (label: string, value: string | string[]) => void;
  getFieldKey: (field: McpFieldConfig) => string;
  fieldErrors: Record<string, string>;
  onButtonInvoke?: (toolName?: string) => void;
  onButtonRefresh?: (value: string) => void;
  onCardAction?: (action: string, cardTitle: string, value?: string) => void;
  onButtonViewAction?: (label: string, value?: string) => void;
  onButtonSelect?: (value?: string, label?: string) => void;
};

/**
 * Registry: map field type from API to renderer. Add new types here to support them dynamically.
 * Form acts as a wrapper – it renders whatever fields exist in data, in order.
 */
function getFieldRenderers(): Record<
  string,
  (
    field: McpFieldConfig,
    ctx: FieldRenderContext,
    key: string,
  ) => React.ReactNode
> {
  return {
    text: (field, ctx, key) => {
      const fieldKey = ctx.getFieldKey(field);
      return (
        <McpInput
          key={key}
          label={field.label}
          name={field.name}
          placeholder={field.placeholder}
          value={(ctx.formData[fieldKey] as string) ?? ""}
          error={ctx.fieldErrors[fieldKey]}
          onChange={ctx.onChange}
        />
      );
    },
    multiselect: (field, ctx, key) => {
      const fieldKey = ctx.getFieldKey(field);
      return (
        <McpMultiSelect
          key={key}
          label={field.label}
          name={field.name}
          options={field.options}
          value={(ctx.formData[fieldKey] as string[]) ?? []}
          error={ctx.fieldErrors[fieldKey]}
          onChange={ctx.onChange}
        />
      );
    },
    button: (field, ctx, key) => {
      const buttons = Array.isArray(field.buttons)
        ? field.buttons
        : [
            {
              label: field.label,
              action: field.action,
              value: (field as { value?: string }).value,
            },
          ];
      return (
        <McpButton
          key={key}
          buttons={buttons}
          formData={ctx.formData}
          onInvokeTool={ctx.onButtonInvoke}
          onRefresh={ctx.onButtonRefresh}
          onViewAction={ctx.onButtonViewAction}
          onSelect={ctx.onButtonSelect}
        />
      );
    },
    card: (field, ctx, key) => {
      const actions: McpCardAction[] = Array.isArray(field.actions)
        ? (field.actions as McpCardAction[])
        : [];
      const tags: string[] = Array.isArray(field.tags)
        ? (field.tags as string[])
        : [];
      const cardTitle = field.label ?? field.name ?? "";
      return (
        <McpCard
          key={key}
          title={cardTitle}
          description={field.description as string | undefined}
          imageUrl={field.imageUrl as string | undefined}
          imageAlt={field.imageAlt as string | undefined}
          tags={tags}
          actions={actions}
          selected={Boolean(field.selected)}
          onAction={(action, value) =>
            ctx.onCardAction?.(action, cardTitle, value)
          }
        />
      );
    },
    carousel: (field, _ctx, key) => {
      const slides: CarouselSlide[] = Array.isArray(field.carouselSlides)
        ? (field.carouselSlides as CarouselSlide[])
        : [];
      return (
        <McpCarousel
          key={key}
          label={field.label}
          name={field.name}
          slides={slides}
        />
      );
    },
    metricsTable: (field, ctx, key) => {
      const rows: MetricsRow[] = Array.isArray(field.metricsRows)
        ? (field.metricsRows as MetricsRow[])
        : [];
      return (
        <McpMetricsTable
          key={key}
          label={field.label}
          name={field.name}
          rows={rows}
          onChange={ctx.onChange}
        />
      );
    },
    table: (field, _ctx, key) => {
      const columns = Array.isArray(field.columns)
        ? (field.columns as string[])
        : [];
      const rows = Array.isArray(field.rows)
        ? (field.rows as Array<Record<string, unknown>>)
        : [];
      return (
        <McpDataTable
          key={key}
          label={field.label}
          name={field.name}
          columns={columns}
          rows={rows}
        />
      );
    },
    metricCard: (field, _ctx, key) => {
      const data = field.data as
        | {
            primary?: MetricValue;
            secondary?: MetricValue[];
            metadata?: Record<string, unknown>;
          }
        | undefined;

      return (
        <McpMetricCard
          key={key}
          title={(field as { title?: string }).title}
          primary={data?.primary}
          secondary={data?.secondary}
          metadata={data?.metadata}
        />
      );
    },
    bpmn: (field, _ctx, key) => {
      const bpmnXml = (field as { bpmnXml?: string }).bpmnXml;
      if (!bpmnXml) return null;
      return <McpBpmnField key={key} xml={bpmnXml} label={field.label} />;
    },
  };
}

const FIELD_RENDERERS = getFieldRenderers();

export const McpForm: React.FC<McpFormProps> = ({
  config,
  onFormDataChange,
  onButtonInvoke,
  onButtonRefresh,
  onCardAction,
  onButtonViewAction,
  onButtonSelect,
  fieldErrors = {},
}) => {
  const [formData, setFormData] = useState<Record<string, unknown>>({});
  const fields = config.fields ?? [];

  useEffect(() => {
    onFormDataChange?.(formData);
  }, [formData, onFormDataChange]);

  const handleChange = useCallback(
    (fieldKey: string, value: string | string[]) => {
      setFormData((prev) => ({ ...prev, [fieldKey]: value }));
    },
    [],
  );

  const getFieldKey = useCallback((field: McpFieldConfig) => {
    return getMcpFieldKey(field);
  }, []);

  const context: FieldRenderContext = {
    formData,
    onChange: handleChange,
    getFieldKey,
    fieldErrors,
    onButtonInvoke,
    onButtonRefresh,
    onCardAction,
    onButtonViewAction,
    onButtonSelect,
  };

  // Group consecutive card fields into grid segments; other fields render standalone.
  const segments: Array<
    | { kind: "card"; items: { field: McpFieldConfig; key: string }[] }
    | { kind: "other"; node: React.ReactNode; key: string }
  > = [];

  fields.forEach((field, index) => {
    const key = field.name ?? field.label ?? `field-${index}`;
    if (field.type === "card") {
      const last = segments[segments.length - 1];
      if (last?.kind === "card") {
        last.items.push({ field, key });
      } else {
        segments.push({ kind: "card", items: [{ field, key }] });
      }
    } else {
      const renderer = field.type ? FIELD_RENDERERS[field.type] : undefined;
      const node = renderer ? (
        renderer(field, context, key)
      ) : (
        <McpFieldFallback key={key} field={field} />
      );
      segments.push({ kind: "other", node, key });
    }
  });

  const cardRenderer = FIELD_RENDERERS["card"];

  return (
    <>
      {segments.map((seg, i) => {
        if (seg.kind === "other")
          return <React.Fragment key={seg.key}>{seg.node}</React.Fragment>;
        // Wrap consecutive cards in a responsive grid
        return (
          <div key={`card-grid-${i}`} className="mcp-card-grid">
            {seg.items.map(({ field, key }) =>
              cardRenderer(field, context, key),
            )}
          </div>
        );
      })}
    </>
  );
};
