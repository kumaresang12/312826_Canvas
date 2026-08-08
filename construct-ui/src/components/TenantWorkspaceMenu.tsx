import React, { useCallback } from 'react';
import type { Selection } from 'react-aria-components';
import { Button, ChevronDownIcon, Dropdown } from '@riai/canvas-ui';
import { useTenantWorkspaces } from './useTenantWorkspaces';
import { WorkspaceMenuSections } from './WorkspaceMenuSections';

function StatusDot() {
  return (
    <span
      aria-hidden="true"
      className="size-1.5 shrink-0 rounded-full"
      style={{ background: 'var(--color-success)' }}
    />
  );
}

/**
 * Header tenant/workspace menu — product wiring over `@riai/canvas-ui` Dropdown + Button
 * (same composition pattern as Framework dropdown-button examples).
 * Selection emits `riai:tenant:scope-changed` via useTenantWorkspaces (plugins: useOn).
 */
export const TenantWorkspaceMenu: React.FC = () => {
  const {
    tenants,
    workspaces,
    status,
    errorMessage,
    selectedId,
    setSelectedId,
    selectedLabel,
  } = useTenantWorkspaces();

  const onSelectionChange = useCallback(
    (keys: Selection) => {
      if (keys === 'all') return;
      const id = [...keys][0];
      if (typeof id === 'string') setSelectedId(id);
    },
    [setSelectedId],
  );

  const selectedKeys = selectedId ? [selectedId] : [];
  const showSections = status === 'ready' && (tenants.length > 0 || workspaces.length > 0);

  return (
    <Dropdown.Root>
      <Button
        size="sm"
        color="secondary"
        aria-label="Select tenant and workspace"
        iconTrailing={ChevronDownIcon}
        className="*:data-icon:size-4"
      >
        <span className="inline-flex min-w-0 items-center gap-1.5">
          <StatusDot />
          <span className="truncate max-w-[220px]">{selectedLabel}</span>
        </span>
      </Button>

      <Dropdown.Popover className="min-w-[280px] max-w-[min(360px,calc(100vw-16px))]">
        <Dropdown.Menu
          aria-label="Select tenant and workspace"
          selectionMode={showSections ? 'single' : 'none'}
          selectedKeys={showSections ? selectedKeys : undefined}
          onSelectionChange={showSections ? onSelectionChange : undefined}
        >
          <WorkspaceMenuSections
            tenants={tenants}
            workspaces={workspaces}
            status={status}
            errorMessage={errorMessage}
          />
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown.Root>
  );
};
