import '@testing-library/jest-dom/vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@reinvention-ai/canvas-core', () => ({
  Dropdown: ({ options, value, onChange, disabled }: any) => (
    <select
      aria-label="Role"
      disabled={disabled}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    >
      {options.map((option: any) => (
        <option key={option.id} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  ),
  IconButton: () => null,
  Input: (props: any) => <input {...props} />,
}));

vi.mock('../auth/hooks/useAuth', () => ({
  useAuth: () => ({
    user: {
      id: 'owner-user',
      name: 'Owner User',
      email: 'owner@example.com',
    },
  }),
}));

vi.mock('../api/session-api', () => ({
  useGetProjectRoles: () => async () => [
    { role_id: 1, role_name: 'owner', description: 'Full control over the project' },
    { role_id: 2, role_name: 'editor', description: 'Can modify project metadata and content' },
    { role_id: 3, role_name: 'member', description: 'Read-only access to project details' },
  ],
}));

vi.mock('../api/auth-fetch', () => ({
  authFetch: vi.fn(async () => ({
    ok: true,
    json: async () => [
      {
        user_id: 'member-user',
        tenant_id: 'tenant-1',
        name: 'Member User',
        email: 'member@example.com',
        preferred_username: 'member@example.com',
        given_name: 'Member',
        family_name: 'User',
        roles: [],
        email_verified: true,
        region: 'us',
        created_at: '',
        updated_at: '',
      },
    ],
  })),
}));

vi.mock('../config/runtime', () => ({
  getConfig: () => 'http://example.test',
}));

import TeamMembersManager from './TeamMembersManager';

describe('TeamMembersManager project role dropdown', () => {
  it('omits owner from assignable roles even for project owners', async () => {
    render(
      <TeamMembersManager
        variant="project"
        currentUserProjectRole="owner"
        initialMembers={[
          {
            id: 'owner-user',
            name: 'Owner User',
            first_name: 'Owner',
            last_name: 'User',
            email: 'owner@example.com',
            role: 'owner',
          },
          {
            id: 'member-user',
            name: 'Member User',
            first_name: 'Member',
            last_name: 'User',
            email: 'member@example.com',
            role: 'member',
          },
        ]}
      />,
    );

    await waitFor(() => {
      expect(screen.getAllByRole('combobox')).toHaveLength(2);
    });

    const assignableRoleDropdown = screen.getAllByRole('combobox')[1];

    expect(within(assignableRoleDropdown).queryByRole('option', { name: /owner/i })).toBeNull();
    expect(
      within(assignableRoleDropdown).getByRole('option', {
        name: 'Editor - Can modify project metadata and content',
      }),
    ).toBeInTheDocument();
    expect(
      within(assignableRoleDropdown).getByRole('option', {
        name: 'Member - Read-only access to project details',
      }),
    ).toBeInTheDocument();
  });
});