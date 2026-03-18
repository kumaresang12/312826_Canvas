import React, { useCallback, useRef } from 'react';

import { useMcpParser } from '../hooks/useMcpParser';

import { McpForm } from './McpForm';

/** Minimal message shape for MCP_UI: type and stringified JSON content */
export interface McpRendererProps {
  response: { type: 'MCP_UI'; content?: string };
  /** Called when user clicks Confirm details – serialized form data is sent to stream API (same as metadata submit) */
  onConfirmSubmit?: (responseText: string) => void | Promise<void>;
}

/** Serialize MCP form data to plain text (same style as metadata: "Label: value" per line) for stream API */
function serializeFormDataToResponse(formData: Record<string, unknown>): string {
  const lines: string[] = [];
  Object.entries(formData).forEach(([label, value]) => {
    if (value === undefined || value === null) return;
    if (Array.isArray(value) && value.length > 0) {
      lines.push(`${label}: ${(value as string[]).join(', ')}`);
    } else if (typeof value === 'string' && value.trim()) {
      lines.push(`${label}: ${value.trim()}`);
    }
  });
  return lines.join('\n');
}

export const McpRenderer: React.FC<McpRendererProps> = ({ response, onConfirmSubmit }) => {
  const parsed = useMcpParser(response.content);
  const formDataRef = useRef<Record<string, unknown>>({});

  const handleFormDataChange = useCallback((formData: Record<string, unknown>) => {
    formDataRef.current = formData;
  }, []);

  const handleConfirmDetails = useCallback(() => {
    const responseText = serializeFormDataToResponse(formDataRef.current);
    if (onConfirmSubmit && responseText.trim()) {
      void Promise.resolve(onConfirmSubmit(responseText));
    }
  }, [onConfirmSubmit]);

  if (parsed == null) {
    return (
      <div className="mcp-renderer mcp-renderer--error" role="alert">
        Unable to load MCP content.
      </div>
    );
  }

  const uiKind = parsed.uiKind;
  const isInputForm = uiKind === 'inputForm';
  const isButtonOnly = uiKind === 'button';

  if (isInputForm || isButtonOnly) {
    return (
      <>
        <div className="mock-form-client">
          <McpForm config={{ fields: parsed.fields }} onFormDataChange={handleFormDataChange} />
        </div>
        {isInputForm && (
          <div className="app-chat__message-form-wrapper">
            <div className="mock-form-client__global-cta-wrapper">
              <button
                type="button"
                className="mock-form-client__cta"
                onClick={handleConfirmDetails}
              >
                Confirm details to continue →
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return (
    <div className="mcp-renderer mcp-renderer--fallback">
      Unsupported MCP UI type: {String(uiKind ?? 'unknown')}.
    </div>
  );
};
