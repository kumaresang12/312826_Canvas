import { useEffect, useRef, useState } from 'react';
import { emitCanvasEvent } from '@riai/canvas-contracts';
import { getWorkspacesMyUrl } from '../api/getCpApiBaseUrl';
import {
  fetchWorkspacesOnce,
  type TenantMenuItem,
} from '../api/workspacesService';

export type WorkspaceMenuStatus = 'loading' | 'ready' | 'empty' | 'error';

function emitTenantScopeChanged(item: TenantMenuItem) {
  emitCanvasEvent('riai:tenant:scope-changed', {
    tenantId: item.id,
    scope: item.section,
    label: item.label,
  });
}

/**
 * Loads tenant/workspace options once per session for the header menu.
 * Product data only — UI stays in TenantWorkspaceMenu.
 *
 * When selection is applied (default after fetch, or user pick), emits
 * `riai:tenant:scope-changed` so plugins / remotes can align via useOn().
 */
export function useTenantWorkspaces(): {
  items: TenantMenuItem[];
  tenants: TenantMenuItem[];
  workspaces: TenantMenuItem[];
  status: WorkspaceMenuStatus;
  errorMessage: string | null;
  selectedId: string | null;
  setSelectedId: (id: string | null) => void;
  selectedLabel: string;
} {
  const [items, setItems] = useState<TenantMenuItem[]>([]);
  const [status, setStatus] = useState<WorkspaceMenuStatus>('loading');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const lastEmittedId = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    const url = getWorkspacesMyUrl();
    if (!url) {
      setStatus('error');
      setErrorMessage('Workspace API is not configured');
      return;
    }

    void fetchWorkspacesOnce(
      (requestUrl) =>
        fetch(requestUrl, {
          method: 'GET',
          credentials: 'include',
          headers: { Accept: 'application/json' },
        }),
      url,
    )
      .then((normalized) => {
        if (!active) return;
        setItems(normalized);
        setErrorMessage(null);
        setStatus(normalized.length === 0 ? 'empty' : 'ready');
        setSelectedId((prev) => {
          if (normalized.length === 0) return null;
          if (prev && normalized.some((item) => item.id === prev)) return prev;
          const firstTenant = normalized.find((item) => item.section === 'tenant');
          return (firstTenant ?? normalized[0])?.id ?? null;
        });
      })
      .catch(() => {
        if (!active) return;
        setStatus('error');
        setErrorMessage('Failed to load workspaces');
      });

    return () => {
      active = false;
    };
  }, []);

  // Broadcast selection for plugins/remotes (Billy: emitCanvasEvent + useOn).
  useEffect(() => {
    if (!selectedId) return;
    const item = items.find((entry) => entry.id === selectedId);
    if (!item) return;
    if (lastEmittedId.current === selectedId) return;
    lastEmittedId.current = selectedId;
    emitTenantScopeChanged(item);
  }, [selectedId, items]);

  const tenants = items.filter((i) => i.section === 'tenant');
  const workspaces = items.filter((i) => i.section === 'workspace');
  const selectedLabel =
    items.find((item) => item.id === selectedId)?.label ??
    items[0]?.label ??
    'Select workspace';

  return {
    items,
    tenants,
    workspaces,
    status,
    errorMessage,
    selectedId,
    setSelectedId,
    selectedLabel,
  };
}
