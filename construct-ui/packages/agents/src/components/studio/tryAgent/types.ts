import type { CSSProperties } from 'react';

export type TryAgentChatMessage = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  isStreaming?: boolean;
};

export type TryAgentActiveTab = 'chat' | 'eval';

export const TRY_AGENT_GREETING =
  "Hi — I'm your agent. I can help you with your task. What would you like to start with?";

export const tryAgentTabStyle = (active: boolean): CSSProperties => ({
  margin: 0,
  padding: '6px 12px',
  border: 'none',
  borderBottom: active
    ? '2px solid var(--color-fg-brand-primary, #46afb8)'
    : '2px solid transparent',
  background: 'transparent',
  color: active
    ? 'var(--color-text-primary, #1e293b)'
    : 'var(--color-text-secondary, #64748b)',
  font: 'inherit',
  fontSize: 13,
  fontWeight: 600,
  cursor: 'pointer',
});
