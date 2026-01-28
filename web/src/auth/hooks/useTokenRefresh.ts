import { useEffect, useRef } from 'react';

import { getTokenExpiryTime } from '../authUtils';

import { useAuth } from './useAuth';

export function useTokenRefresh() {
  const { status, refreshSession } = useAuth();
  const refreshTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (status !== 'authenticated') {
      return;
    }

    const scheduleRefresh = () => {
      // Clear existing timer
      if (refreshTimerRef.current !== null) {
        window.clearTimeout(refreshTimerRef.current);
      }

      const expiryTime = getTokenExpiryTime();
      if (!expiryTime) return;

      // Refresh 60 seconds before expiry
      const refreshTime = expiryTime - Date.now() - 60000;

      if (refreshTime > 0) {
        refreshTimerRef.current = window.setTimeout(async () => {
          try {
            await refreshSession();
            // Reschedule after successful refresh
            scheduleRefresh();
          } catch (error) {
            console.error('Auto-refresh failed:', error);
            // AuthProvider will handle logout
          }
        }, refreshTime);
      } else {
        // Token already expired, refresh immediately
        refreshSession().then(scheduleRefresh).catch(console.error);
      }
    };

    scheduleRefresh();

    return () => {
      if (refreshTimerRef.current !== null) {
        window.clearTimeout(refreshTimerRef.current);
      }
    };
  }, [status, refreshSession]);
}
