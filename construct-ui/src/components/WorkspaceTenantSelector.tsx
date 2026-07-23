import React, { useEffect, useState } from 'react';
import { ChevronDown } from '@untitledui/icons';
import { fetchMyWorkspaces, type WorkspaceItem, type WorkspacesResponse } from '../api/workspaces';
import { useWorkspace } from '../hooks/useWorkspace';

interface WorkspaceTenantSelectorProps {
  onSelect?: (workspace: WorkspaceItem) => void;
}

/**
 * Workspace/Tenant selector dropdown for the header.
 * Displays available tenants and workspaces, allowing users to switch context.
 * Selection is stored in the WorkspaceContext for use by other components.
 */
export const WorkspaceTenantSelector: React.FC<WorkspaceTenantSelectorProps> = ({
  onSelect,
}) => {
  const { currentWorkspace, setCurrentWorkspace } = useWorkspace();
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<WorkspacesResponse>({ workspaces: [] });
  const [selected, setSelected] = useState<WorkspaceItem | null>(null);

  useEffect(() => {
    const load = async () => {
      try {
        setLoading(true);
        setError(null);
        const response = await fetchMyWorkspaces();
        setData(response);
        
        // Pre-select first tenant or workspace, or use context value if available
        if (currentWorkspace) {
          setSelected(currentWorkspace);
        } else if (response.workspaces.length > 0) {
          const firstItem = response.workspaces[0];
          setSelected(firstItem);
          setCurrentWorkspace(firstItem);
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to load workspaces';
        setError(message);
        console.error('[WorkspaceTenantSelector] Load failed:', err);
      } finally {
        setLoading(false);
      }
    };

    void load();
  }, []);

  const handleSelect = (workspace: WorkspaceItem) => {
    setSelected(workspace);
    setCurrentWorkspace(workspace);
    setIsOpen(false);
    onSelect?.(workspace);
  };

  // Group workspaces by type
  const tenants = data.workspaces.filter(w => w.workspace_type === 'tenant');
  const workspaces = data.workspaces.filter(w => w.workspace_type === 'workspace');
  const hasWorkspaces = workspaces.length > 0;

  // Show loading state
  if (loading) {
    return (
      <button
        type="button"
        disabled
        className="inline-flex items-center gap-1.5 h-8 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-background)]/70 px-2.5 text-[13px] font-medium text-[var(--color-text-secondary)] opacity-60"
        aria-label="Loading workspace..."
      >
        <span className="w-1.5 h-1.5 rounded-full animate-pulse bg-[var(--color-text-secondary)]" />
        <span className="truncate max-w-[220px]">Loading...</span>
      </button>
    );
  }

  // Fallback if no workspace selected and API returned empty
  const workspace = selected || {
    id: 'default',
    name: 'Workspace',
    description: 'Default Workspace',
    workspace_type: 'workspace' as const,
    status: 'active' as const,
    owners: [],
    created_at: new Date().toISOString(),
  };

  if (error) {
    console.warn('[WorkspaceTenantSelector] Error:', error);
  }

  const displayName = workspace.name;

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="inline-flex items-center gap-1.5 h-8 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-background)]/70 hover:bg-[var(--color-background-hover)]/60 px-2.5 text-[13px] font-medium text-[var(--color-text-default)] transition-colors duration-150"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-label="Select workspace or tenant"
      >
        <span
          className="w-1.5 h-1.5 rounded-full flex-shrink-0"
          style={{
            backgroundColor: workspace.status === 'active' ? 'rgb(33, 196, 93)' : 'rgb(107, 114, 128)',
          }}
          aria-hidden="true"
        />
        <span className="truncate max-w-[220px]">{displayName}</span>
        <ChevronDown
          size={14}
          className="w-3.5 h-3.5 text-[var(--color-text-secondary)] flex-shrink-0"
          aria-hidden="true"
        />
      </button>

      {isOpen && (
        <div
          role="menu"
          aria-orientation="vertical"
          className="absolute right-0 mt-1 z-50 min-w-[280px] rounded-xl border border-[var(--color-border-default)] bg-[var(--color-background-popover)] shadow-lg p-1.5 text-[var(--color-text-default)] overflow-hidden"
          style={{
            animation: 'fadeInZoom 0.15s ease-out',
          }}
        >
          {/* Tenant section */}
          {tenants.length > 0 && (
            <>
              <div className="px-2 py-1.5 text-[11px] uppercase tracking-wider text-[var(--color-text-secondary)] font-medium">
                Tenant
              </div>
              {tenants.map((tenant) => (
                <button
                  key={tenant.id}
                  role="menuitem"
                  onClick={() => handleSelect(tenant)}
                  className={`w-full relative flex cursor-pointer select-none items-center rounded-lg px-3 py-2 outline-none transition-colors text-[13px] ${
                    workspace.id === tenant.id
                      ? 'bg-[var(--color-background-hover)]'
                      : 'hover:bg-[var(--color-background-hover)]'
                  }`}
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full mr-2 flex-shrink-0"
                    style={{
                      backgroundColor: tenant.status === 'active' ? 'rgb(33, 196, 93)' : 'rgb(107, 114, 128)',
                    }}
                    aria-hidden="true"
                  />
                  <span className="flex-1 truncate text-left">{tenant.name}</span>
                  {workspace.id === tenant.id && (
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="24"
                      height="24"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="w-3.5 h-3.5 text-[var(--color-text-default)] flex-shrink-0"
                      aria-hidden="true"
                    >
                      <path d="M20 6 9 17l-5-5" />
                    </svg>
                  )}
                </button>
              ))}
            </>
          )}

          {/* Separator */}
          {tenants.length > 0 && hasWorkspaces && (
            <div
              role="separator"
              aria-orientation="horizontal"
              className="-mx-1 my-1 h-px bg-[var(--color-border-default)]"
            />
          )}

          {/* Workspace section */}
          {hasWorkspaces && (
            <>
              <div className="px-2 py-1.5 text-[11px] uppercase tracking-wider text-[var(--color-text-secondary)] font-medium">
                Workspace
              </div>
              {workspaces.map((ws) => (
                <button
                  key={ws.id}
                  role="menuitem"
                  onClick={() => handleSelect(ws)}
                  className={`w-full relative flex cursor-pointer select-none items-center rounded-lg px-3 py-2 outline-none transition-colors text-[13px] ${
                    workspace.id === ws.id
                      ? 'bg-[var(--color-background-hover)]'
                      : 'hover:bg-[var(--color-background-hover)]'
                  }`}
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full mr-2 flex-shrink-0"
                    style={{
                      backgroundColor: ws.status === 'active' ? 'rgb(33, 196, 93)' : 'rgb(107, 114, 128)',
                    }}
                    aria-hidden="true"
                  />
                  <span className="flex-1 truncate text-left">{ws.name}</span>
                  {workspace.id === ws.id && (
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="24"
                      height="24"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="w-3.5 h-3.5 text-[var(--color-text-default)] flex-shrink-0"
                      aria-hidden="true"
                    >
                      <path d="M20 6 9 17l-5-5" />
                    </svg>
                  )}
                </button>
              ))}
            </>
          )}
        </div>
      )}

      <style>{`
        @keyframes fadeInZoom {
          from {
            opacity: 0;
            transform: scale(0.95);
          }
          to {
            opacity: 1;
            transform: scale(1);
          }
        }
      `}</style>
    </div>
  );
};
