import React, { useState } from 'react';

export interface McpButtonConfig {
  label?: string;
  action?: string;
  description?: string;
  [key: string]: unknown;
}

export interface McpButtonProps {
  buttons: McpButtonConfig[];
  formData: Record<string, unknown>;
  onInvokeTool?: () => void;
  /** Called when a button with action=refresh ("No, Thanks") is clicked; receives the button value */
  onRefresh?: (value: string) => void;
  /** Called when a button with action=view/continue is clicked; triggers MCP UI flow */
  onViewAction?: (label: string) => void;
  /** Called when a button should submit a HITL response */
  onHitlResponse?: (btn?: McpButtonConfig) => void;
}

export const McpButton: React.FC<McpButtonProps> = ({ buttons, formData: _formData, onInvokeTool, onRefresh, onViewAction, onHitlResponse }) => {
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  const handleClick = (index: number, btn: McpButtonConfig) => {
    setSelectedIndex(index);
    if (btn.action === 'invokeTool' || btn.action === 'generatePpt') {
      onInvokeTool?.();
      return;
    }
    if (btn.action === 'view' || btn.action === 'continue') {
      // Trigger MCP UI flow (show checkbox, carousel, etc.)
      const label = (btn.label ?? 'Strategy Blueprint') as string;
      onViewAction?.(label);
      return;
    }
    if (btn.action === 'hitl_response') {
      onHitlResponse?.(btn);
      return;
    }
    if (btn.action === 'refresh') {
      // No Thanks: keep the 'refresh' action comparison, but send to stream + custom API
      const value = (btn['Value'] ?? btn['value'] ?? btn.label ?? 'No, Thanks') as string;
      onRefresh?.(value);
      return;
    }
    // unknown action – no-op
  };

  return (
    <div className="button-group">
      {buttons.map((btn, i) => (
        <button
          key={i}
          type="button"
          className={`button-group__option ${selectedIndex === i ? 'active' : ''}`}
          onClick={() => handleClick(i, btn)}
        >
          <div className="button-group__title">{btn.label ?? 'Submit'}</div>
          {btn.description && (
            <div className="button-group__desc">{btn.description}</div>
          )}
        </button>
      ))}
    </div>
  );
};
