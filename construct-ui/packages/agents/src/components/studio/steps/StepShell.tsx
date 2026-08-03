import React from 'react';

export type StepShellProps = {
  title: string;
  subtitle: string;
  children?: React.ReactNode;
};

/** Shared layout chrome for each studio step panel. */
export const StepShell: React.FC<StepShellProps> = ({ title, subtitle, children }) => (
  <section
    style={{
      width: 'min(100%, 45rem)',
      maxWidth: '100%',
      display: 'flex',
      flexDirection: 'column',
      gap: '1.375rem',
      position: 'relative',
      zIndex: 1,
      boxSizing: 'border-box',
    }}
  >
    <header style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <h2
        style={{
          margin: 0,
          fontSize: '1.375rem',
          fontWeight: 700,
          lineHeight: 1.3,
          color: 'var(--color-text-primary, #1e293b)',
        }}
      >
        {title}
      </h2>
      <p style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--color-text-secondary, #64748b)' }}>
        {subtitle}
      </p>
    </header>
    {children}
  </section>
);
