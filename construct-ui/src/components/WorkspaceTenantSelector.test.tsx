import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { WorkspaceTenantSelector } from './WorkspaceTenantSelector';

// Mock the API
vi.mock('../api/workspaces', () => ({
  fetchMyWorkspaces: vi.fn(),
}));

import { fetchMyWorkspaces } from '../api/workspaces';

describe('WorkspaceTenantSelector', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should render button with selected workspace', async () => {
    const mockWorkspaces = {
      workspaces: [
        {
          id: '1',
          name: 'Takeda',
          description: 'Master tenant',
          workspace_type: 'tenant' as const,
          status: 'active' as const,
          owners: [],
          created_at: '2026-07-21T12:09:59.034940Z',
        },
      ],
    };

    vi.mocked(fetchMyWorkspaces).mockResolvedValueOnce(mockWorkspaces);

    render(<WorkspaceTenantSelector />);

    await waitFor(() => {
      expect(screen.getByText(/Takeda/)).toBeInTheDocument();
    });

    expect(screen.getByLabelText('Select workspace or tenant')).toBeInTheDocument();
  });

  it('should open dropdown on button click', async () => {
    const mockWorkspaces = {
      workspaces: [
        {
          id: '1',
          name: 'Takeda',
          description: 'Master tenant',
          workspace_type: 'tenant' as const,
          status: 'active' as const,
          owners: [],
          created_at: '2026-07-21T12:09:59.034940Z',
        },
        {
          id: '2',
          name: 'Takeda Supply Chain',
          description: 'Supply chain workspace',
          workspace_type: 'workspace' as const,
          status: 'active' as const,
          owners: [],
          created_at: '2026-07-21T12:09:59.034940Z',
        },
      ],
    };

    vi.mocked(fetchMyWorkspaces).mockResolvedValueOnce(mockWorkspaces);

    render(<WorkspaceTenantSelector />);

    const button = await waitFor(() =>
      screen.getByLabelText('Select workspace or tenant'),
    );

    fireEvent.click(button);

    await waitFor(() => {
      expect(screen.getByText('TENANT')).toBeInTheDocument();
      expect(screen.getByText('WORKSPACE')).toBeInTheDocument();
    });
  });

  it('should group tenants and workspaces in dropdown', async () => {
    const mockWorkspaces = {
      workspaces: [
        {
          id: '1',
          name: 'Takeda',
          description: 'Master tenant',
          workspace_type: 'tenant' as const,
          status: 'active' as const,
          owners: [],
          created_at: '2026-07-21T12:09:59.034940Z',
        },
        {
          id: '2',
          name: 'Takeda Supply Chain',
          description: 'Supply chain workspace',
          workspace_type: 'workspace' as const,
          status: 'active' as const,
          owners: [],
          created_at: '2026-07-21T12:09:59.034940Z',
        },
        {
          id: '3',
          name: 'Takeda HR',
          description: 'HR workspace',
          workspace_type: 'workspace' as const,
          status: 'active' as const,
          owners: [],
          created_at: '2026-07-21T12:09:59.034940Z',
        },
      ],
    };

    vi.mocked(fetchMyWorkspaces).mockResolvedValueOnce(mockWorkspaces);

    render(<WorkspaceTenantSelector />);

    const button = await waitFor(() =>
      screen.getByLabelText('Select workspace or tenant'),
    );

    fireEvent.click(button);

    await waitFor(() => {
      const tenantSection = screen.getByText('TENANT');
      const workspaceSection = screen.getByText('WORKSPACE');

      expect(tenantSection).toBeInTheDocument();
      expect(workspaceSection).toBeInTheDocument();

      // Check for workspace items
      expect(screen.getByText('Takeda Supply Chain')).toBeInTheDocument();
      expect(screen.getByText('Takeda HR')).toBeInTheDocument();
    });
  });

  it('should call onSelect callback when workspace is selected', async () => {
    const onSelect = vi.fn();
    const mockWorkspaces = {
      workspaces: [
        {
          id: '1',
          name: 'Takeda',
          description: 'Master tenant',
          workspace_type: 'tenant' as const,
          status: 'active' as const,
          owners: [],
          created_at: '2026-07-21T12:09:59.034940Z',
        },
        {
          id: '2',
          name: 'Takeda Supply Chain',
          description: 'Supply chain workspace',
          workspace_type: 'workspace' as const,
          status: 'active' as const,
          owners: [],
          created_at: '2026-07-21T12:09:59.034940Z',
        },
      ],
    };

    vi.mocked(fetchMyWorkspaces).mockResolvedValueOnce(mockWorkspaces);

    render(<WorkspaceTenantSelector onSelect={onSelect} />);

    const button = await waitFor(() =>
      screen.getByLabelText('Select workspace or tenant'),
    );

    fireEvent.click(button);

    const workspaceOption = await waitFor(() =>
      screen.getByText('Takeda Supply Chain'),
    );

    fireEvent.click(workspaceOption);

    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({
        id: '2',
        name: 'Takeda Supply Chain',
      }),
    );
  });

  it('should handle API errors gracefully', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(fetchMyWorkspaces).mockRejectedValueOnce(new Error('API Error'));

    render(<WorkspaceTenantSelector />);

    await waitFor(() => {
      expect(consoleErrorSpy).toHaveBeenCalled();
    });

    consoleErrorSpy.mockRestore();
  });
});
