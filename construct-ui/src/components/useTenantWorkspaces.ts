import { useEffect, useState } from 'react';
import { getWorkspacesMyUrl } from '../api/getCpApiBaseUrl';
import {
  fetchWorkspacesOnce,
  type TenantMenuItem,
} from '../api/workspacesService';

export type WorkspaceMenuStatus = 'loading' | 'ready' | 'empty' | 'error';

/**
 * Loads tenant/workspace options once per session for the header menu.
 * Product data only — UI stays in TenantWorkspaceMenu.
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
