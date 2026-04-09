import React, { useState } from 'react';

import { Button } from '@/components/ui/button';

export interface McpButtonConfig {
  label?: string;
  action?: string;
  variant?: 'default' | 'outline' | 'secondary' | 'ghost' | 'destructive' | 'link';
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
}

export const McpButton: React.FC<McpButtonProps> = ({ buttons, formData: _formData, onInvokeTool, onRefresh, onViewAction }) => {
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
    if (btn.action === 'refresh') {
      // No Thanks: keep the 'refresh' action comparison, but send to stream + custom API
      const value = (btn['Value'] ?? btn['value'] ?? btn.label ?? 'No, Thanks') as string;
      onRefresh?.(value);
      return;
    }
    // unknown action – no-op
  };

  return (
    <div className="mcp-button-group flex gap-2">
      {buttons.map((btn, i) => (
        <Button
          key={i}
          type="button"
          variant={btn.variant ?? 'default'}
          size="default"
          className={selectedIndex === i ? 'ring-2 ring-primary' : ''}
          onClick={() => handleClick(i, btn)}
        >
          {btn.label ?? 'Submit'}
        </Button>
      ))}
    </div>
  );
};
