import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StudioUserPicker } from './StudioUserPicker';
import type { TenantUser } from '../../api/users';

const USERS: TenantUser[] = [
  {
    user_id: 'u1',
    tenant_id: 't1',
    given_name: 'Jeremy',
    family_name: 'Zucker',
    email: 'jeremy.zucker@gmail.com',
  },
  {
    user_id: 'u2',
    tenant_id: 't1',
    given_name: 'Diana',
    family_name: 'Jackob',
    email: 'dianajackob@gmail.com',
  },
  {
    user_id: 'u3',
    tenant_id: 't1',
    given_name: 'Martin',
    family_name: 'Diana',
    email: 'martindiana@email.com',
  },
];

describe('StudioUserPicker', () => {
  it('shows avatar initial with Name, email rows', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(
      <StudioUserPicker valueUserId="" users={USERS} onSelect={onSelect} />,
    );

    await user.click(screen.getByRole('combobox', { name: /user name/i }));

    const list = screen.getByTestId('studio-user-suggestions');
    expect(list).toHaveTextContent('Jeremy Zucker');
    expect(list).toHaveTextContent('jeremy.zucker@gmail.com');
    expect(list).toHaveTextContent('Diana Jackob');
    expect(list).toHaveTextContent('Martin Diana');
    expect(list).toHaveTextContent('J');
    expect(list).toHaveTextContent('D');
    expect(list).toHaveTextContent('M');

    await user.click(screen.getByRole('button', { name: /jeremy zucker/i }));
    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({ user_id: 'u1' }),
    );
  });
});
