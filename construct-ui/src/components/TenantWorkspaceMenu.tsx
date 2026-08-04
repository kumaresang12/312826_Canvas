import React, { useCallback } from 'react';
import type { Selection } from 'react-aria-components';
import { Button, ChevronDownIcon, Dropdown } from '@riai/canvas-ui';
import type { TenantMenuItem } from '../api/workspacesService';
import { useTenantWorkspaces } from './useTenantWorkspaces';

function StatusDot() {
  return (
    <span
      aria-hidden="true"
      className="size-1.5 shrink-0 rounded-full"
      style={{ background: 'var(--color-success)' }}
    />
  );
}

function WorkspaceSection({
  title,
  items,
}: {
  title: string;
  items: TenantMenuItem[];
}) {
  if (items.length === 0) return null;
  return (
    <Dropdown.Section>
      <Dropdown.SectionHeader className="px-4 pt-1.5 pb-1 text-[11px] font-medium tracking-wide text-tertiary uppercase">
        {title}
      </Dropdown.SectionHeader>
      {items.map((item) => (
        <Dropdown.Item
          key={item.id}
          id={item.id}
          textValue={item.label}
          label={item.label}
          selectionIndicator="checkmark"
        />
      ))}
    </Dropdown.Section>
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
          {status === 'error' && (
            <Dropdown.Item isDisabled label={errorMessage ?? 'Failed to load workspaces'} />
          )}
          {status === 'empty' && (
            <Dropdown.Item isDisabled label="No workspaces available" />
          )}
          {status === 'loading' && (
            <Dropdown.Item isDisabled label="Loading workspaces…" />
          )}

          {showSections && <WorkspaceSection title="Tenant" items={tenants} />}
          {showSections && tenants.length > 0 && workspaces.length > 0 && (
            <Dropdown.Separator />
          )}
          {showSections && <WorkspaceSection title="Workspace" items={workspaces} />}
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown.Root>
  );
};
