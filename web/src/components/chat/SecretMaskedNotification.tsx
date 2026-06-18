import React, { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import type { SecretDetectedEvent } from '../../chat/hooks/useSecureChatInput';

interface SecretMaskedNotificationProps {
  event: SecretDetectedEvent | null;
  onDismiss: () => void;
  className?: string;
  /** Auto-dismiss delay in milliseconds (default 4000). */
  durationMs?: number;
}

/**
 * Transient inline notice that appears after a credential is detected and
 * masked in the input. Auto-dismisses after `durationMs`. Renders nothing
 * when `event` is `null`.
 */
const SecretMaskedNotification: React.FC<SecretMaskedNotificationProps> = ({
  event,
  onDismiss,
  className,
  durationMs = 4000,
}) => {
  const { t } = useTranslation('chat');

  useEffect(() => {
    if (!event) return;
    const timer = window.setTimeout(onDismiss, durationMs);
    return () => window.clearTimeout(timer);
  }, [event, onDismiss, durationMs]);

  if (!event) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      // The `event.id` key forces React to remount the element on each new
      // detection so the fade-in animation re-fires.
      key={event.id}
      className={[
        'inline-flex items-center gap-2 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-700 shadow-sm',
        'animate-[fadeIn_120ms_ease-out]',
        className ?? '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <span aria-hidden>🔒</span>
      <span>{t('secretMasked?.detectedAndMasked', { label: event.label })}</span>
    </div>
  );
};

export default SecretMaskedNotification;
