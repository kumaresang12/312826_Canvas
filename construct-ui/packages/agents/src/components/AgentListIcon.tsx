import React from 'react';
import { img } from '@riai/canvas-ui';
import { resolveStudioAgentIcon } from './studio/studioAgentIcons';

export type AgentListIconProps = {
  /** API `icon` — Studio id (`zap`), `/images/…` path, data URL, or empty. */
  icon?: string | null;
  size?: number;
};

function imageSrcFromIcon(raw: string): string | null {
  if (raw.startsWith('data:') || raw.startsWith('blob:') || /^https?:\/\//i.test(raw)) {
    return raw;
  }
  if (raw.includes('/images/')) {
    const file = raw.split('/images/').pop();
    return file ? img(file) : null;
  }
  // Bare asset filenames saved by older create flow (e.g. lightbulb.svg)
  if (/\.(svg|png|jpe?g|webp)$/i.test(raw) && !raw.includes('://')) {
    return img(raw.replace(/^\//, ''));
  }
  return null;
}

/**
 * Agents list / card avatar — Framework `resolveIcon` + Studio local SVGs,
 * or an `<img>` for legacy `/images/` paths. Never renders the raw id string.
 */
export const AgentListIcon: React.FC<AgentListIconProps> = ({ icon, size = 24 }) => {
  const raw = (icon ?? '').trim();

  if (!raw || raw === 'custom') {
    return (
      <span data-testid="agent-list-icon-fallback" aria-hidden>
        {resolveStudioAgentIcon('bot', { size }) ?? '🤖'}
      </span>
    );
  }

  const src = imageSrcFromIcon(raw);
  if (src) {
    return (
      <img
        data-testid="agent-list-icon-img"
        src={src}
        alt=""
        width={size}
        height={size}
        style={{ width: size, height: size, objectFit: 'contain' }}
      />
    );
  }

  const resolved = resolveStudioAgentIcon(raw, { size });
  if (resolved) {
    return (
      <span
        data-testid="agent-list-icon"
        data-icon={raw}
        style={{
          display: 'inline-flex',
          color: 'var(--color-text-secondary, #64748b)',
        }}
      >
        {resolved}
      </span>
    );
  }

  return (
    <span data-testid="agent-list-icon-fallback" aria-hidden>
      {resolveStudioAgentIcon('bot', { size }) ?? '🤖'}
    </span>
  );
};
