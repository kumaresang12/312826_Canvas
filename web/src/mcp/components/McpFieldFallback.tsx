import React from 'react';
import { useTranslation } from 'react-i18next';

import type { McpFieldConfig } from '../hooks/useMcpParser';

export interface McpFieldFallbackProps {
  field: McpFieldConfig;
}

/** Renders unsupported or unknown field types without breaking the form */
export const McpFieldFallback: React.FC<McpFieldFallbackProps> = ({ field }) => {
  const { t } = useTranslation('mcp');
  const label = field.label ?? field.name ?? field.type;
  return (
    <div className="mcp-field mcp-field--unsupported">
      {label && <div className="mcp-field__label">{label}</div>}
      <div className="mcp-field__helper" aria-hidden>
        {t('fieldFallback?.unsupportedType', { type: field.type })}
      </div>
    </div>
  );
};
