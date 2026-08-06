import React from 'react';
import { RocketIcon } from '../StudioIcons';

export const DeploymentBanner: React.FC = () => (
  <div
    role="status"
    style={{
      display: 'flex',
      alignItems: 'flex-start',
      gap: 10,
      padding: '12px 14px',
      borderRadius: 10,
      border: '1px solid var(--color-border-brand, #b8e0e4)',
      background: 'var(--color-bg-brand-primary, rgba(70, 175, 184, 0.08))',
      color: 'var(--color-text-secondary, #475569)',
      fontSize: 13,
      lineHeight: 1.45,
    }}
  >
    <span
      aria-hidden
      style={{
        display: 'inline-flex',
        marginTop: 2,
        color: 'var(--color-fg-brand-primary, #46afb8)',
      }}
    >
      <RocketIcon />
    </span>
    <span>
      Deployment is managed by <strong>Reinvention.AI Marketplace</strong>. No external cloud setup
      required.
    </span>
  </div>
);
