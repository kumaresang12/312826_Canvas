import React, { createContext, useContext } from 'react';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { clearCachedWorkspaces } from '../api/workspacesService';

type SelectionHandler = ((keys: Set<string>) => void) | undefined;
const SelectionCtx = createContext<SelectionHandler>(undefined);

/**
 * Lightweight stand-in for @riai/canvas-ui Dropdown/Button so vitest does not
 * load the published package CSS. Mirrors the compound API we compose against.
 */
vi.mock('@riai/canvas-ui', () => {
  const Root = ({ children }: { children: React.ReactNode }) => <div>{children}</div>;
  const Button = ({
    children,
    'aria-label': ariaLabel,
  }: {
    children: React.ReactNode;
    'aria-label'?: string;
  }) => (
    <button type="button" aria-label={ariaLabel}>
      {children}
    </button>
  );
  const Popover = ({ children }: { children: React.ReactNode }) => <>{children}</>;
  const Menu = ({
    children,
    onSelectionChange,
  }: {
    children: React.ReactNode;
    onSelectionChange?: (keys: Set<string>) => void;
  }) => (
    <SelectionCtx.Provider value={onSelectionChange}>
      <div role="menu" data-testid="workspace-menu">
        {children}
      </div>
    </SelectionCtx.Provider>
  );
  const Section = ({ children }: { children: React.ReactNode }) => <div>{children}</div>;
  const SectionHeader = ({ children }: { children: React.ReactNode }) => <div>{children}</div>;
  const Separator = () => <hr />;
  const Item = ({
    id,
    label,
    isDisabled,
  }: {
    id?: string;
    label?: string;
    isDisabled?: boolean;
  }) => {
    const onSelectionChange = useContext(SelectionCtx);
    return (
      <button
        type="button"
        role="menuitem"
        disabled={isDisabled}
        onClick={() => {
          if (id && onSelectionChange) onSelectionChange(new Set([id]));
        }}
      >
        {label}
      </button>
    );
  };

  return {
    Button,
    ChevronDownIcon: () => <span data-testid="chevron" />,
    Dropdown: { Root, Popover, Menu, Section, SectionHeader, Item, Separator },
  };
});

import { TenantWorkspaceMenu } from './TenantWorkspaceMenu';

const workspacesPayload = {
  workspaces: [
    {
      id: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
      name: 'Master Tenant',
      workspace_type: 'tenant',
    },
    {
      id: '6a01270b-8ac7-4268-b933-4f87b044fb1e',
      name: 'Takeda Intelligent Service Platform',
      workspace_type: 'workspace',
    },
    {
      id: '7f6bf5f3-e5c5-491f-b8e7-1fae03c03fca',
      name: 'Takeda Supply Chain',
      workspace_type: 'workspace',
    },
  ],
};

describe('TenantWorkspaceMenu', () => {
  beforeEach(() => {
    clearCachedWorkspaces();
    (globalThis as { __RIAI_CONFIG__?: Record<string, string> }).__RIAI_CONFIG__ = {
      VITE_CP_API_BASE_URL: 'https://cp.example.com/riai/cp-superadmin-backend',
    };
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => workspacesPayload,
      })),
    );
  });

  afterEach(() => {
    clearCachedWorkspaces();
    delete (globalThis as { __RIAI_CONFIG__?: unknown }).__RIAI_CONFIG__;
    vi.unstubAllGlobals();
  });

  it('renders canvas-ui trigger and lists tenants/workspaces', async () => {
    render(<TenantWorkspaceMenu />);

    const trigger = screen.getByRole('button', { name: /select tenant and workspace/i });
    await waitFor(() => {
      expect(trigger).toHaveTextContent('Master Tenant');
    });

    const menu = screen.getByRole('menu');
    expect(within(menu).getByText('Tenant')).toBeInTheDocument();
    expect(within(menu).getByText('Workspace')).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /master tenant/i })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /takeda supply chain/i })).toBeInTheDocument();
  });

  it('updates the trigger label when a workspace is selected', async () => {
    render(<TenantWorkspaceMenu />);

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /select tenant and workspace/i }),
      ).toHaveTextContent('Master Tenant');
    });

    fireEvent.click(screen.getByRole('menuitem', { name: /takeda supply chain/i }));

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /select tenant and workspace/i }),
      ).toHaveTextContent('Takeda Supply Chain');
    });
  });

  it('emits canvas:riai:tenant:scope-changed when a workspace is selected', async () => {
    const listener = vi.fn();
    window.addEventListener('canvas:riai:tenant:scope-changed', listener as EventListener);

    render(<TenantWorkspaceMenu />);

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /select tenant and workspace/i }),
      ).toHaveTextContent('Master Tenant');
    });

    // Default selection already emitted once.
    expect(listener).toHaveBeenCalled();
    listener.mockClear();

    fireEvent.click(screen.getByRole('menuitem', { name: /takeda supply chain/i }));

    await waitFor(() => {
      expect(listener).toHaveBeenCalledTimes(1);
    });

    const event = listener.mock.calls[0][0] as CustomEvent;
    expect(event.detail).toEqual({
      tenantId: '7f6bf5f3-e5c5-491f-b8e7-1fae03c03fca',
      scope: 'workspace',
      label: 'Takeda Supply Chain',
    });

    window.removeEventListener('canvas:riai:tenant:scope-changed', listener as EventListener);
  });
});
