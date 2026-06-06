import React, { useMemo } from 'react';

import { summarizeSecrets } from '../../chat/utils/secretMasking';

interface SecretWarningBadgeProps {
  text: string;
  className?: string;
}

/**
 * Renders a small inline notice when the supplied text contains one or more
 * recognized secret tokens. The notice is purely informational — submission is
 * not blocked. Renders nothing when no secrets are detected.
 */
const SecretWarningBadge: React.FC<SecretWarningBadgeProps> = ({ text, className }) => {
  const counts = useMemo(() => summarizeSecrets(text), [text]);

  if (counts.size === 0) return null;

  const total = Array.from(counts.values()).reduce((sum, n) => sum + n, 0);
  const labelParts: string[] = [];
  for (const [label, count] of counts.entries()) {
    labelParts.push(count > 1 ? `${count} ${label}s` : label);
  }
  const summary = labelParts.join(', ');

  return (
    <div
      role="status"
      aria-live="polite"
      className={[
        'inline-flex items-center gap-2 rounded-full border border-amber-400/50 bg-amber-400/10 px-3 py-1 text-xs font-medium text-amber-700',
        className ?? '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <span aria-hidden>🔒</span>
      <span>
        {total === 1
          ? `${summary} detected — it will be masked when displayed`
          : `${summary} detected — they will be masked when displayed`}
      </span>
    </div>
  );
};

export default SecretWarningBadge;
