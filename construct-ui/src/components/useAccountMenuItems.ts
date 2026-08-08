import { useCallback, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@riai/canvas-shell';
import type { AccountMenuItem } from '@riai/canvas-ui';
import { getMicrositeUrl } from '../api/getMicrositeUrl';
import { clearCachedWorkspaces } from '../api/workspacesService';
import {
  DEFAULT_ACCOUNT_LANGUAGE,
  DEFAULT_ACCOUNT_PERSONA,
  type AccountLanguageId,
  type AccountPersonaId,
} from './accountMenuOptions';
import { buildAccountMenuItems } from './buildAccountMenuItems';
import { useTenantWorkspaces } from './useTenantWorkspaces';

/**
 * Product wiring for Framework Sidebar account menu:
 * hardcoded Persona / Language, dynamic Workspace (useTenantWorkspaces), action routes.
 *
 * Requires `@riai/canvas-ui` with AccountMenu `submenu` support (Framework bump).
 */
export function useAccountMenuItems(): AccountMenuItem[] {
  const navigate = useNavigate();
  const { logout } = useAuth();
  const [personaId, setPersonaId] = useState<AccountPersonaId>(DEFAULT_ACCOUNT_PERSONA);
  const [languageId, setLanguageId] = useState<AccountLanguageId>(DEFAULT_ACCOUNT_LANGUAGE);
  const {
    tenants,
    workspaces,
    status,
    errorMessage,
    selectedId,
    setSelectedId,
  } = useTenantWorkspaces();

  const onSettings = useCallback(() => {
    navigate('/profile');
  }, [navigate]);

  const onHelpSupport = useCallback(() => {
    navigate('/home/support');
  }, [navigate]);

  const onFeedback = useCallback(() => {
    navigate('/home/support');
  }, [navigate]);

  const onAboutReinvention = useCallback(() => {
    const micrositeUrl = getMicrositeUrl();
    if (!micrositeUrl) {
      console.warn('Missing VITE_MICROSITE_URL configuration for About Reinvention');
      return;
    }
    window.open(micrositeUrl, '_blank', 'noopener,noreferrer');
  }, []);

  const onLogout = useCallback(() => {
    clearCachedWorkspaces();
    void logout();
  }, [logout]);

  return useMemo(
    () =>
      buildAccountMenuItems({
        personaId,
        onPersonaSelect: setPersonaId,
        languageId,
        onLanguageSelect: setLanguageId,
        tenants,
        workspaces,
        workspaceStatus: status,
        workspaceErrorMessage: errorMessage,
        workspaceSelectedId: selectedId,
        onWorkspaceSelect: setSelectedId,
        onSettings,
        onHelpSupport,
        onFeedback,
        onAboutReinvention,
        onLogout,
      }) as AccountMenuItem[],
    [
      personaId,
      languageId,
      tenants,
      workspaces,
      status,
      errorMessage,
      selectedId,
      onSettings,
      onHelpSupport,
      onFeedback,
      onAboutReinvention,
      onLogout,
    ],
  );
}
