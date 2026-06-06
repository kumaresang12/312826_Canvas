import { useCallback, useEffect, useRef, useState } from 'react';

import {
  applySecureMask,
  collectVaultIdsInText,
  resolveSecureMask,
} from '../utils/secretMasking';

export interface SecretDetectedEvent {
  /** Monotonically increasing id so consumers can re-trigger animations. */
  id: number;
  /** Human-readable summary, e.g. "GitHub PAT" or "2 secrets". */
  label: string;
  /** Wall-clock timestamp; useful for auto-dismiss timers. */
  at: number;
}

export interface UseSecureChatInputResult {
  /** Value to bind to the textarea — already contains masked placeholders. */
  displayValue: string;
  /** Bind to the textarea's `onChange` (or call manually after a paste). */
  setDisplayValue: (next: string) => void;
  /**
   * Call right before sending. Substitutes every placeholder in `text` (or
   * the current display value if omitted) with its real value.
   */
  resolveBeforeSend: (text?: string) => string;
  /** Clears the display value and forgets every vault entry. */
  reset: () => void;
  /** Latest "credential detected" event, or `null` if none has fired yet. */
  notification: SecretDetectedEvent | null;
  /** Dismiss the current notification (e.g. when its timer expires). */
  dismissNotification: () => void;
}

/**
 * Controlled-input hook that intercepts every change, replaces newly typed or
 * pasted credentials with opaque placeholders, and remembers the real values
 * in a private vault so they can be re-substituted at send time.
 */
export const useSecureChatInput = (initial: string = ''): UseSecureChatInputResult => {
  const [displayValue, setRawDisplayValue] = useState<string>(initial);
  const vaultRef = useRef<Map<string, string>>(new Map());
  const eventCounterRef = useRef(0);
  const [notification, setNotification] = useState<SecretDetectedEvent | null>(null);

  // Garbage-collect vault entries whose placeholders no longer appear in the
  // text (the user deleted them).
  const gcVault = useCallback((text: string) => {
    const liveIds = collectVaultIdsInText(text);
    if (liveIds.size === vaultRef.current.size) return;
    for (const id of vaultRef.current.keys()) {
      if (!liveIds.has(id)) vaultRef.current.delete(id);
    }
  }, []);

  const setDisplayValue = useCallback(
    (next: string) => {
      const { masked, newlyDetected } = applySecureMask(next, vaultRef.current);
      if (newlyDetected.length > 0) {
        eventCounterRef.current += 1;
        const label =
          newlyDetected.length === 1
            ? newlyDetected[0].label
            : `${newlyDetected.length} secrets`;
        setNotification({
          id: eventCounterRef.current,
          label,
          at: Date.now(),
        });
      }
      gcVault(masked);
      setRawDisplayValue(masked);
    },
    [gcVault],
  );

  const resolveBeforeSend = useCallback(
    (text?: string): string => resolveSecureMask(text ?? displayValue, vaultRef.current),
    [displayValue],
  );

  const reset = useCallback(() => {
    vaultRef.current.clear();
    setRawDisplayValue('');
    setNotification(null);
  }, []);

  const dismissNotification = useCallback(() => {
    setNotification(null);
  }, []);

  // Defensive: if the consumer mutates `displayValue` directly via some other
  // route, ensure the vault GC catches up on unmount.
  useEffect(() => {
    return () => {
      vaultRef.current.clear();
    };
  }, []);

  return {
    displayValue,
    setDisplayValue,
    resolveBeforeSend,
    reset,
    notification,
    dismissNotification,
  };
};
