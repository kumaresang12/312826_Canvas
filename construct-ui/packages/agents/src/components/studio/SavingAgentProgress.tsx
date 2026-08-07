import React from 'react';

export type SavingAgentProgressProps = {
  agentName: string;
};

/**
 * Full-area loader while Guardrails Save POSTs /v1/agents.
 */
export const SavingAgentProgress: React.FC<SavingAgentProgressProps> = ({ agentName }) => {
  const name = agentName.trim() || 'Untitled agent';

  return (
    <div
      data-testid="studio-saving-agent"
      role="status"
      aria-live="polite"
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 16,
        flex: 1,
        minHeight: 0,
        width: '100%',
        padding: '3rem 1.5rem',
        boxSizing: 'border-box',
        textAlign: 'center',
        background: 'var(--color-bg-primary, #ffffff)',
      }}
    >
      <div
        aria-hidden
        style={{
          width: 40,
          height: 40,
          borderRadius: '50%',
          border: '3px solid var(--color-border-secondary, #e5e7eb)',
          borderTopColor: 'var(--color-fg-brand-primary, #46afb8)',
          animation: 'studio-save-spin 0.8s linear infinite',
        }}
      />
      <p
        style={{
          margin: 0,
          fontSize: 18,
          fontWeight: 600,
          color: 'var(--color-text-primary, #1e293b)',
        }}
      >
        {name} is Saving agent...
      </p>
      <style>{`@keyframes studio-save-spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
};
