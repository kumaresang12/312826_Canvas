import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';

export interface McpButtonConfig {
  label?: string;
  action?: string;
  "tool-name"?: string;
  [key: string]: unknown;
}

export interface McpButtonProps {
  buttons: McpButtonConfig[];
  formData: Record<string, unknown>;
  onInvokeTool?: (toolName?: string, label?: string) => void;
  /** Called when a button with action=refresh ("No, Thanks") is clicked; receives the button value */
  onRefresh?: (value: string) => void;
}

export const McpButton: React.FC<McpButtonProps> = ({ buttons, formData: _formData, onInvokeTool, onRefresh }) => {
  const { t } = useTranslation('mcp');
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  const handleClick = (index: number, btn: McpButtonConfig) => {
    setSelectedIndex(index);
    if (btn.action === 'invokeTool') {
      onInvokeTool?.(btn["tool-name"], btn.label);
      return;
    }
    if (btn.action === 'refresh') {
      // No Thanks: keep the 'refresh' action comparison, but send to stream + custom API
      const value = (btn['Value'] ?? btn['value'] ?? btn.label ?? t('button?.noThanks')) as string;
      onRefresh?.(value);
      return;
    }
    // unknown action – no-op
  };

  return (
    <div className="mcp-button-group">
      {buttons.map((btn, i) => (
        <button
          key={i}
          type="button"
          className={`mcp-button-group__option${selectedIndex === i ? ' mcp-button-group__option--active' : ''}`}
          onClick={() => handleClick(i, btn)}
        >
          {btn.label ?? t('button?.submit')}
        </button>
      ))}
    </div>
  );
};
