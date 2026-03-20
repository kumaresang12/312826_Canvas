import React from 'react';

import type { McpFieldConfig } from '../hooks/useMcpParser';

export interface McpFieldFallbackProps {
  field: McpFieldConfig;
}

/** Renders unsupported or unknown field types without breaking the form */
export const McpFieldFallback: React.FC<McpFieldFallbackProps> = ({ field }) => {
  const label = field.label ?? field.name ?? field.type;
  return (
    <div className="mcp-field mcp-field--unsupported">
      {label && <div className="mcp-field__label">{label}</div>}
      <div className="mcp-field__helper" aria-hidden>
        Unsupported field type: {field.type}
      </div>
    </div>
  );
};
