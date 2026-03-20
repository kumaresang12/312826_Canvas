import React, { useState } from 'react';

export interface McpButtonConfig {
  label?: string;
  action?: string;
  [key: string]: unknown;
}

export interface McpButtonProps {
  buttons: McpButtonConfig[];
  formData: Record<string, unknown>;
}

export const McpButton: React.FC<McpButtonProps> = ({ buttons, formData }) => {
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  const handleClick = (index: number, action?: string) => {
    setSelectedIndex(index);
    if (action === 'invokeTool') {
      console.info('[MCP] formData:', formData);
      return;
    }
    if (action === 'refresh') {
      // No Thanks: no page refresh, just visual selection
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
          onClick={() => handleClick(i, btn.action)}
        >
          {btn.label ?? 'Submit'}
        </button>
      ))}
    </div>
  );
};
