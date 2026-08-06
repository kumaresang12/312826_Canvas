import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { AuthProvider } from '@/auth/context/AuthProvider';
import { LegacyChromeProvider } from '@/contexts/LegacyChromeContext';
import { ProjectsProvider } from '@/contexts/ProjectsContext';
import { ThemeProvider } from '@/theme';
import JourneyPage from '@/pages/JourneyPage';
import { LegacyCanvasEventBridge } from './LegacyCanvasEventBridge';
import {
  getDraftMountEpoch,
  subscribeDraftMountEpoch,
} from '../../legacy/src/shims/navigation/draftChatIntent';
import { isLegacySidebarEnabled } from '../../legacy/src/isLegacySidebarEnabled';
import { ThemeModeBridge } from '../../../src/theme/ThemeModeBridge';
import './canvas-shell.css';

/**
 * Canvas-page session/journey cleanup when `/playground/:chatSessionId` changes.
 *
 * Distinct from the app-level shim `PlaygroundSessionStateSync` (legacy navigation
 * shim), which fills missing `sessionId` from the path on refresh/history. This
 * component focuses on inject-from-param + clearing stale journey_ids on chat
 * switches inside the canvas host.
 *
 * Depends on `chatSessionId` only — `location.state` is read via a ref so we do
 * not re-run on every state-only navigation (state identity changes often).
 */
const CanvasSessionStateCleanup: React.FC = () => {
  const { chatSessionId } = useParams<{ chatSessionId?: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const locationRef = useRef(location);
  locationRef.current = location;

  useEffect(() => {
    if (!chatSessionId) return;

    const { pathname, search, hash, state: rawState } = locationRef.current;
    const state = (rawState ?? {}) as Record<string, unknown>;
    if (typeof state.sessionId === 'string' && state.sessionId === chatSessionId) {
      return;
    }
    if (
      state.openAmsRemediateChat === true &&
      typeof state.amsChatSessionId === 'string' &&
      state.amsChatSessionId === chatSessionId
    ) {
      return;
    }

    navigate(
      { pathname, search, hash },
      {
        replace: true,
        state: {
          ...state,
          sessionId: chatSessionId,
          // Switching chats via path — drop the previous chat's journey from
          // router state so session resume cannot inherit it (journey_ids: []
          // chats must not load the prior tab's /draft).
          ...(typeof state.sessionId === 'string' &&
          state.sessionId !== chatSessionId
            ? { journey_ids: [], journeyId: undefined }
            : !state.sessionId
              ? { journey_ids: [], journeyId: undefined }
              : {}),
        },
      },
    );
  }, [chatSessionId, navigate]);

  return null;
};

/**
 * Remount JourneyPage when construct-ui marks draft New chat intent.
 * Cancels in-flight JourneyPage initializePlayground() that would otherwise
 * REPLACE the new draft tab back onto an already-open chat (shell PUSH alone
 * cannot stop that async completion).
 */
const JourneyPageHost: React.FC = () => {
  const [epoch, setEpoch] = useState(getDraftMountEpoch);
  useEffect(() => subscribeDraftMountEpoch(() => setEpoch(getDraftMountEpoch())), []);
  return <JourneyPage key={epoch} />;
};

/**
 * Mounts the legacy Chat+Canvas workspace inside the new shell.
 *
 * Provider tree mirrors LegacyApp — all the same providers are needed because
 * JourneyPage → AppShell → Canvas are deeply coupled to them. Key differences:
 *
 *   - hideLegacyChrome: true when shell owns chrome (Header/Sidebar/tabs in construct-ui).
 *     false when VITE_NEW_SIDEBAR=false — AppShell renders legacy Header + Sidebar again.
 *   - No LegacyRoutes — JourneyPage is mounted directly at the shell route
 *
 * Prefer unregistering this plugin via shouldDeferPluginToLegacy when legacy is on
 * so LegacyApp owns /playground (full chrome + no canvas-shell.css host).
 *
 * data-canvas-shell-host scopes the canvas-shell.css sizing corrections to
 * this subtree only (collapses empty header/sidebar grid when hideLegacyChrome).
 */
export const CanvasPage: React.FC = () => (
  <LegacyChromeProvider value={{ hideLegacyChrome: !isLegacySidebarEnabled() }}>
    <ThemeProvider initialTenant="default" initialMode="light">
      <ThemeModeBridge />
      <AuthProvider>
        <ProjectsProvider>
          <div data-canvas-shell-host="" style={{ height: '100%', minHeight: 0, overflow: 'hidden' }}>
            <CanvasSessionStateCleanup />
            <LegacyCanvasEventBridge />
            <JourneyPageHost />
          </div>
        </ProjectsProvider>
      </AuthProvider>
    </ThemeProvider>
  </LegacyChromeProvider>
);
