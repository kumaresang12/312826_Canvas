import React, { useEffect } from 'react';
import { Lock01 } from '@untitledui/icons';

import type { SecretDetectedEvent } from '../../types';

interface SecretMaskedNotificationProps {
  event: SecretDetectedEvent | null;
  onDismiss: () => void;
  className?: string;
  durationMs?: number;
}

/**
 * Transient pill notification shown when the input detected and masked a secret.
 * Auto-dismisses after `durationMs` (default 4000ms).
 * Remounts on each new event via `key={event.id}` to replay the CSS fade-in.
 */
export const SecretMaskedNotification: React.FC<SecretMaskedNotificationProps> = ({
  event,
  onDismiss,
  className,
  durationMs = 4000,
}) => {
  useEffect(() => {
    if (!event) return;
    const id = window.setTimeout(onDismiss, durationMs);
    return () => window.clearTimeout(id);
  }, [event, onDismiss, durationMs]);

  if (!event) return null;

  return (
    <div
      key={event.id}
      role="status"
      aria-live="polite"
      className={['chat-secret-notification', className].filter(Boolean).join(' ')}
    >
      <Lock01 aria-hidden className="chat-secret-notification__icon" />
      <span className="chat-secret-notification__text">
        {event.label} detected and securely masked.
      </span>
    </div>
  );
};
