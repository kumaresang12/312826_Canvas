import React, { useCallback, useEffect, useState } from "react";

import type { McpFieldConfig } from "../hooks/useMcpParser";
import { getMcpFieldKey } from "../utils/fieldKey";

import { McpButton, McpButtonConfig } from "./McpButton";
import { McpSelect } from "./McpSelect";
import { McpFieldFallback } from "./McpFieldFallback";
import { McpInput } from "./McpInput";
import { McpMultiSelect } from "./McpMultiSelect";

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
  /** Called when a button should submit a HITL response */
  onButtonHitl?: (btn?: McpButtonConfig) => void;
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
  onButtonHitl?: (btn?: McpButtonConfig) => void;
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
          options={((field.options as unknown) as string[]) ?? []}
          value={(ctx.formData[fieldKey] as string[]) ?? []}
          error={ctx.fieldErrors[fieldKey]}
          onChange={ctx.onChange}
        />
      );
    },
    select: (field, ctx, key) => {
      const fieldKey = ctx.getFieldKey(field);
      return (
        <McpSelect
          key={key}
          label={field.label}
          name={field.name}
          options={(field.options as unknown as Array<{ label?: string; value?: string }>) ?? []}
          value={(ctx.formData[fieldKey] as string) ?? ''}
          error={ctx.fieldErrors[fieldKey]}
          onChange={ctx.onChange}
        />
      );
    },
    button: (field, ctx, key) => {
      const buttons: McpButtonConfig[] = Array.isArray(field.buttons)
        ? (field.buttons as McpButtonConfig[])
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
          onHitlResponse={ctx.onButtonHitl}
        />
      );
    },
  };
}

const FIELD_RENDERERS = getFieldRenderers();

export const McpForm: React.FC<McpFormProps> = ({
  config,
  onFormDataChange,
  onButtonInvoke,
  onButtonRefresh,
  onButtonHitl,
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
    onButtonHitl,
  };

  return (
    <>
      {fields.map((field, index) => {
        const fieldKey = getFieldKey(field);
        const key = fieldKey || `field-${index}`;
        const renderer = field.type ? FIELD_RENDERERS[field.type] : undefined;
        if (renderer) {
          return renderer(field, context, key);
        }
        return <McpFieldFallback key={key} field={field} />;
      })}
    </>
  );
};
