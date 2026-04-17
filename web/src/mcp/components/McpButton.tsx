import React, { useState } from 'react';

export interface McpButtonConfig {
  label?: string;
  action?: string;
  description?: string;
  "tool-name"?: string;
  [key: string]: unknown;
}

export interface McpButtonProps {
  buttons: McpButtonConfig[];
  formData: Record<string, unknown>;
  onInvokeTool?: (toolName?: string) => void;
  /** Called when a button with action=refresh ("No, Thanks") is clicked; receives the button value */
  onRefresh?: (value: string) => void;
  /** Called when a button with action=view/continue is clicked; triggers MCP UI flow */
  onViewAction?: (label: string, value?: string) => void;
  /** Called when a button with action=select is clicked (e.g. workbench selection); receives value and label */
  onSelect?: (value?: string, label?: string) => void;
}

export const McpButton: React.FC<McpButtonProps> = ({ buttons, formData: _formData, onInvokeTool, onRefresh, onViewAction, onSelect }) => {
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  const handleClick = (index: number, btn: McpButtonConfig) => {
    setSelectedIndex(index);
    if (btn.action === 'invokeTool') {
      onInvokeTool?.(btn["tool-name"]);
      return;
    }
    if (btn.action === 'select') {
      const value = (btn['value'] ?? btn['Value']) as string | undefined;
      onSelect?.(value, btn.label);
      return;
    }
    if (btn.action === 'view' || btn.action === 'continue') {
      const label = (btn.label ?? 'Strategy Blueprint') as string;
      const value = (btn['value'] ?? btn['Value']) as string | undefined;
      onViewAction?.(label, value);
      return;
    }
    if (btn.action === 'refresh') {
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
