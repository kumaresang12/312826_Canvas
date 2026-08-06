import React from 'react';
import { Button, Input } from '@riai/canvas-ui';
import type { TenantUser } from '../../../../api/users';
import type { StudioFormState, StudioUser } from '../../../../types/studio';
import {
  USER_DUPLICATE_MESSAGE,
  USER_ROLE_OPTIONS,
  isDuplicateUser,
} from '../../../../types/studio';
import { StudioSelectField } from '../../StudioSelectField';
import { StudioUserPicker } from '../../StudioUserPicker';
import { CloseIcon, PlusIcon } from '../../StudioIcons';
import { fieldLabelStyle } from '../../studioFieldStyles';
import { identityErrorTextStyle } from './styles';

export type IdentityUsersSectionProps = {
  state: StudioFormState;
  tenantUsers: TenantUser[];
  usersLoadError: string | null;
  useTenantUserSelect: boolean;
  updateUser: (index: number, partial: Partial<StudioUser>) => void;
  selectTenantUser: (index: number, user: TenantUser | null) => void;
  updateUserNameFreeText: (index: number, name: string) => void;
  addUser: () => void;
  removeUser: (index: number) => void;
};

export const IdentityUsersSection: React.FC<IdentityUsersSectionProps> = ({
  state,
  tenantUsers,
  usersLoadError,
  useTenantUserSelect,
  updateUser,
  selectTenantUser,
  updateUserNameFreeText,
  addUser,
  removeUser,
}) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
    <span style={fieldLabelStyle}>Users</span>
    {usersLoadError ? (
      <p role="alert" style={identityErrorTextStyle}>
        {usersLoadError}
      </p>
    ) : null}
    {state.users.map((user, index) => {
      const duplicate = isDuplicateUser(state.users, index);
      const showRemove = state.users.length > 1;
      return (
        <div key={`studio-user-${index}`} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: showRemove
                ? 'minmax(0, 1fr) minmax(8rem, 10rem) auto'
                : 'minmax(0, 1fr) minmax(8rem, 10rem)',
              gap: 12,
              alignItems: 'end',
            }}
          >
            {useTenantUserSelect ? (
              <StudioUserPicker
                aria-label={index === 0 ? 'User name' : `User ${index + 1} name`}
                placeholder="e.g. Maya Chen"
                valueUserId={user.userId ?? ''}
                users={tenantUsers}
                excludeUserIds={state.users
                  .map((row) => row.userId)
                  .filter((id): id is string => Boolean(id))}
                onSelect={(picked) => selectTenantUser(index, picked)}
              />
            ) : (
              <Input
                aria-label={index === 0 ? 'User name' : `User ${index + 1} name`}
                placeholder="e.g. Maya Chen"
                size="sm"
                value={user.name}
                onChange={(name) => updateUserNameFreeText(index, name)}
              />
            )}
            <StudioSelectField
              aria-label={index === 0 ? 'User role' : `User ${index + 1} role`}
              size="sm"
              value={user.role}
              options={USER_ROLE_OPTIONS}
              onChange={(role) => updateUser(index, { role: role as StudioUser['role'] })}
            />
            {showRemove ? (
              <Button
                type="button"
                color="tertiary"
                size="sm"
                aria-label={`Remove user ${index + 1}`}
                onPress={() => removeUser(index)}
              >
                <CloseIcon />
              </Button>
            ) : null}
          </div>
          {duplicate ? (
            <p role="alert" style={identityErrorTextStyle}>
              {USER_DUPLICATE_MESSAGE}
            </p>
          ) : null}
        </div>
      );
    })}
    <div>
      <Button
        type="button"
        color="link-color"
        size="sm"
        iconLeading={PlusIcon}
        onPress={addUser}
      >
        Add user
      </Button>
    </div>
  </div>
);
