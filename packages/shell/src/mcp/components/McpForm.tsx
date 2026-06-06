import React, { useCallback, useEffect, useRef, useState } from "react";

import type { McpFieldConfig } from "../hooks/useMcpParser";
import { getMcpFieldKey } from "../utils/fieldKey";

import { McpButton } from "./McpButton";
import { McpDocumentViewer } from "./McpDocumentViewer";
import { McpFieldFallback } from "./McpFieldFallback";
import { McpInput } from "./McpInput";
import { McpMultiSelect } from "./McpMultiSelect";

export interface McpFormConfig {
  fields?: McpFieldConfig[];
}

export interface McpFormProps {
  config: McpFormConfig;
  /**
   * Notify parent of formData changes.
   * `isUserChange` is `true` only when the user actively modified a field
   * (false on initial hydration from sessionStorage).
   */
  onFormDataChange?: (
    formData: Record<string, unknown>,
    isUserChange: boolean,
  ) => void;
  /** Called when a button with action=invokeTool is clicked */
  onButtonInvoke?: (toolName?: string, label?: string) => void;
  /** Called when a button with action=refresh ("No, Thanks") is clicked; value sent to APIs */
  onButtonRefresh?: (value: string) => void;
  /** Inline field-level validation errors keyed by field label */
  fieldErrors?: Record<string, string>;
  /**
   * When provided, form values are persisted to sessionStorage under this key
   * so that user selections (checkboxes, text inputs) survive page refreshes.
   * Composed by McpRenderer as `mcp-form-{chatSessionId}-{messageId}`.
   */
  persistKey?: string;
  initialValues?: Record<string, unknown>;
}

type FieldRenderContext = {
  formData: Record<string, unknown>;
  onChange: (label: string, value: string | string[]) => void;
  getFieldKey: (field: McpFieldConfig) => string;
  fieldErrors: Record<string, string>;
  onButtonInvoke?: (toolName?: string, label?: string) => void;
  onButtonRefresh?: (value: string) => void;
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
  const renderDocumentViewer = (
    field: McpFieldConfig,
    _ctx: FieldRenderContext,
    key: string,
  ) => {
    const data =
      field.data && !Array.isArray(field.data) && typeof field.data === "object"
        ? (field.data as Record<string, unknown>)
        : undefined;

    const fileUrl =
      (typeof field.url === "string" && field.url) ||
      (typeof field.src === "string" && field.src) ||
      (typeof data?.url === "string" && data.url) ||
      (typeof data?.src === "string" && data.src) ||
      "";

    const rawDocuments = Array.isArray(field.documents)
      ? field.documents
      : Array.isArray(data?.documents)
        ? (data?.documents as unknown[])
        : [];

    const documents = rawDocuments
      .map((doc) => {
        if (!doc || typeof doc !== "object") return null;
        const item = doc as Record<string, unknown>;
        const url =
          (typeof item.url === "string" && item.url) ||
          (typeof item.src === "string" && item.src) ||
          "";
        if (!url) return null;
        return {
          label: typeof item.label === "string" ? item.label : undefined,
          url,
          fileName:
            typeof item.fileName === "string"
              ? item.fileName
              : typeof item.name === "string"
                ? item.name
                : undefined,
          fileType:
            typeof item.fileType === "string"
              ? item.fileType
              : typeof item.type === "string"
                ? item.type
                : undefined,
          viewer:
            item.viewer === "auto" ||
            item.viewer === "office" ||
            item.viewer === "google"
              ? (item.viewer as "auto" | "office" | "google")
              : undefined,
          height: typeof item.height === "number" ? item.height : undefined,
          downloadUrl:
            typeof item.downloadUrl === "string" ? item.downloadUrl : undefined,
        };
      })
      .filter((doc): doc is NonNullable<typeof doc> => doc !== null);

    return (
      <McpDocumentViewer
        key={key}
        label={field.label}
        url={fileUrl}
        documents={documents.length > 0 ? documents : undefined}
        fileName={
          (typeof field.fileName === "string" && field.fileName) ||
          (typeof data?.fileName === "string" && data.fileName) ||
          (typeof data?.name === "string" && data.name) ||
          undefined
        }
        fileType={
          (typeof field.fileType === "string" && field.fileType) ||
          (typeof data?.fileType === "string" && data.fileType) ||
          (typeof data?.type === "string" && data.type) ||
          undefined
        }
        viewer={
          (typeof field.viewer === "string" &&
            (field.viewer as "auto" | "office" | "google")) ||
          (typeof data?.viewer === "string"
            ? (data.viewer as "auto" | "office" | "google")
            : undefined)
        }
        height={
          typeof field.height === "number"
            ? field.height
            : typeof data?.height === "number"
              ? data.height
              : undefined
        }
        downloadUrl={
          (typeof field.downloadUrl === "string" && field.downloadUrl) ||
          (typeof data?.downloadUrl === "string" && data.downloadUrl) ||
          undefined
        }
      />
    );
  };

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
    password: (field, ctx, key) => {
      const fieldKey = ctx.getFieldKey(field);
      return (
        <McpInput
          key={key}
          type="password"
          label={field.label}
          name={field.name}
          placeholder={field.placeholder}
          value={(ctx.formData[fieldKey] as string) ?? ""}
          error={ctx.fieldErrors[fieldKey]}
          onChange={ctx.onChange}
        />
      );
    },
    checkbox: (field, ctx, key) => {
      const fieldKey = ctx.getFieldKey(field);
      const checked = ctx.formData[fieldKey] === true || ctx.formData[fieldKey] === "true";
      return (
        <label key={key} className="mcp-field mcp-field--checkbox">
          <input
            type="checkbox"
            checked={checked}
            onChange={(e) => ctx.onChange(fieldKey, e.target.checked ? "true" : "")}
          />
          <span>{field.label ?? field.name}</span>
        </label>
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
        />
      );
    },
    documentViewer: renderDocumentViewer,
    document: renderDocumentViewer,
  };
}

const FIELD_RENDERERS = getFieldRenderers();

export const McpForm: React.FC<McpFormProps> = ({
  config,
  onFormDataChange,
  onButtonInvoke,
  onButtonRefresh,
  fieldErrors = {},
  persistKey,
  initialValues,
}) => {
  // True when the current formData came from sessionStorage on mount and the user
  // hasn't actively changed anything yet.  Resets to false on first user interaction.
  const isHydratedRef = useRef(false);

  const [formData, setFormData] = useState<Record<string, unknown>>(() => {
    if (initialValues && config.fields) {
      const seeded: Record<string, unknown> = {};
      for (const field of config.fields) {
        const name = field.name;
        if (!name) continue;
        if (name in initialValues) {
          seeded[getMcpFieldKey(field)] = initialValues[name];
        }
      }
      if (Object.keys(seeded).length > 0) {
        isHydratedRef.current = true;
        return seeded;
      }
    }
    if (!persistKey) return {};
    try {
      const raw = sessionStorage.getItem(persistKey);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        if (Object.keys(parsed).length > 0) {
          isHydratedRef.current = true;
          return parsed;
        }
      }
    } catch {
      // ignore parse/storage errors
    }
    return {};
  });
  const fields = config.fields ?? [];

  useEffect(() => {
    if (persistKey) {
      try {
        if (Object.keys(formData).length > 0) {
          sessionStorage.setItem(persistKey, JSON.stringify(formData));
        }
      } catch {
        // ignore storage errors (private mode, quota exceeded, etc.)
      }
    }
    // isHydratedRef.current is true only on the initial render with restored values.
    // The parent uses this flag to suppress the Continue button until the user
    // actively changes something.
    onFormDataChange?.(formData, !isHydratedRef.current);
  }, [formData, onFormDataChange, persistKey]);

  const handleChange = useCallback(
    (fieldKey: string, value: string | string[]) => {
      isHydratedRef.current = false; // user is now actively interacting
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
