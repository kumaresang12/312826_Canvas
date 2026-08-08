import React from 'react';
import { Dropdown } from '@riai/canvas-ui';
import type { TenantMenuItem } from '../api/workspacesService';
import type { WorkspaceMenuStatus } from './useTenantWorkspaces';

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
 * Tenant / Workspace sections for the header TenantWorkspaceMenu
 * (same CP data as the account-menu Workspace submenu via useTenantWorkspaces).
 */
export function WorkspaceMenuSections({
  tenants,
  workspaces,
  status,
  errorMessage,
}: {
  tenants: TenantMenuItem[];
  workspaces: TenantMenuItem[];
  status: WorkspaceMenuStatus;
  errorMessage: string | null;
}): React.ReactElement {
  const showSections = status === 'ready' && (tenants.length > 0 || workspaces.length > 0);

  return (
    <>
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
      {showSections && tenants.length > 0 && workspaces.length > 0 && <Dropdown.Separator />}
      {showSections && <WorkspaceSection title="Workspace" items={workspaces} />}
    </>
  );
}
