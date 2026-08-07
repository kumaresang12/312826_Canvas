import React from 'react';
import { img } from '../utils/assets';

export type AgentListIconProps = {
  icon?: string | null;
  size?: number;
};

/**
 * Web standalone stub. Under construct-ui, Vite shims this module to
 * `packages/agents/src/components/AgentListIcon.tsx` (Framework + Studio SVGs).
 */
export const AgentListIcon: React.FC<AgentListIconProps> = ({ icon, size = 24 }) => {
  const raw = (icon ?? '').trim();
  if (raw && raw.includes('/images/')) {
    const file = raw.split('/images/').pop();
    if (file) {
      return (
        <img
          src={img(file)}
          alt=""
          width={size}
          height={size}
          style={{ width: size, height: size, objectFit: 'contain' }}
        />
      );
    }
  }
  return <span aria-hidden>🤖</span>;
};
