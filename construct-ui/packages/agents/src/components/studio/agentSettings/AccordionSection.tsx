import React from 'react';
import type { StudioAgentSettingsSection } from '../../../types/studio';
import { ChevronDownIcon } from '../StudioIcons';
import { cardStyle, sectionLabelStyle } from './styles';

export type AccordionSectionProps = {
  id: StudioAgentSettingsSection;
  title: string;
  open: boolean;
  onToggle: () => void;
  summary?: React.ReactNode;
  titleExtra?: React.ReactNode;
  children: React.ReactNode;
};

export const AccordionSection: React.FC<AccordionSectionProps> = ({
  id,
  title,
  open,
  onToggle,
  summary,
  titleExtra,
  children,
}) => (
  <section style={cardStyle} data-testid={`studio-agent-settings-${id}`}>
    <button
      type="button"
      aria-expanded={open}
      aria-controls={`agent-settings-panel-${id}`}
      id={`agent-settings-heading-${id}`}
      onClick={onToggle}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        width: '100%',
        margin: 0,
        padding: 0,
        border: 'none',
        background: 'transparent',
        cursor: 'pointer',
        font: 'inherit',
      }}
    >
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
        <span style={sectionLabelStyle}>{title}</span>
        {titleExtra}
      </span>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
        {!open && summary ? (
          <span style={{ fontSize: 12, color: 'var(--color-text-tertiary, #94a3b8)' }}>
            {summary}
          </span>
        ) : null}
        <span
          aria-hidden
          style={{
            display: 'inline-flex',
            color: 'var(--color-fg-tertiary, #9ca3af)',
            transform: open ? undefined : 'rotate(-90deg)',
            transition: 'transform 120ms ease',
          }}
        >
          <ChevronDownIcon />
        </span>
      </span>
    </button>
    {open ? (
      <div
        id={`agent-settings-panel-${id}`}
        role="region"
        aria-labelledby={`agent-settings-heading-${id}`}
        style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
      >
        {children}
      </div>
    ) : null}
  </section>
);
