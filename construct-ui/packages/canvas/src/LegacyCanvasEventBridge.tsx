import React from 'react';
import { useOn } from '@riai/canvas-contracts';

/**
 * Bridges framework `emitCanvasEvent('riai:*')` events to the legacy window
 * CustomEvents that `web/src/components/Canvas.tsx` still listens for
 * (`open-chat-tab`, `open-ams-dashboard`).
 *
 * Keep this until Canvas migrates to useOn('riai:…') directly.
 */
export const LegacyCanvasEventBridge: React.FC = () => {
  useOn('riai:chat:open', (detail) => {
    window.dispatchEvent(new CustomEvent('open-chat-tab', { detail }));
  });

  useOn('riai:ams:open', (detail) => {
    window.dispatchEvent(new CustomEvent('open-ams-dashboard', { detail }));
  });

  return null;
};
