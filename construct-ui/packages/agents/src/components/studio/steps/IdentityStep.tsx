import React, { useEffect, useMemo, useState } from 'react';
import { Button, TextField } from '@riai/canvas-ui';
import {
  fetchTenantUsers,
  tenantUserDisplayName,
  type TenantUser,
} from '../../../api/users';
import type { StudioFormState, StudioUser } from '../../../types/studio';
import {
  AGENT_NAME_DUPLICATE_MESSAGE,
  AGENT_NAME_MAX_LENGTH,
  AGENT_PATTERN_OPTIONS,
  BUSINESS_GOAL_MAX_LENGTH,
  CATEGORY_OPTIONS,
  DESCRIPTION_MAX_LENGTH,
  KNOWN_AGENT_NAMES,
  SUCCESS_METRICS_MAX,
  USER_DUPLICATE_MESSAGE,
  USER_ROLE_OPTIONS,
  isAgentNameTaken,
  isDuplicateUser,
} from '../../../types/studio';
import { StudioSelectField } from '../StudioSelectField';
import { StudioTextArea } from '../StudioTextArea';
import { StudioIconPicker } from '../StudioIconPicker';
import { StudioUserPicker } from '../StudioUserPicker';
import { CloseIcon, PlusIcon } from '../StudioIcons';
import { StepShell } from './StepShell';

export type IdentityStepProps = {
  state: StudioFormState;
  onStateChange: (state: StudioFormState) => void;
  /** Registered agent names for uniqueness (API later). */
  existingAgentNames?: readonly string[];
};

const fieldStack = {
  display: 'flex',
  flexDirection: 'column',
  gap: '1.25rem',
  width: '100%',
} as const;

const addLinkStyle = {
  color: 'var(--color-fg-brand-primary, var(--color-text-brand-primary, #46afb8))',
  fontWeight: 500,
  fontSize: 14,
  gap: 6,
} as const;

const errorTextStyle = {
  margin: 0,
  fontSize: 12,
  lineHeight: 1.4,
  color: 'var(--color-fg-error-primary, #d92d20)',
} as const;

function matchTenantUser(tenantUsers: TenantUser[], name: string): TenantUser | undefined {
  const key = name.trim().toLowerCase();
  if (!key) return undefined;
  return tenantUsers.find((user) => tenantUserDisplayName(user).toLowerCase() === key);
}

/** Identity step — AC: name, category, description, icon, users, goals, metrics, pattern. */
export const IdentityStep: React.FC<IdentityStepProps> = ({
  state,
  onStateChange,
  existingAgentNames = KNOWN_AGENT_NAMES,
}) => {
  const patch = (partial: Partial<StudioFormState>) => onStateChange({ ...state, ...partial });
  const selectedPattern =
    AGENT_PATTERN_OPTIONS.find((pattern) => pattern.value === state.agentPattern) ??
    AGENT_PATTERN_OPTIONS[0];

  const [tenantUsers, setTenantUsers] = useState<TenantUser[]>([]);
  const [usersLoadError, setUsersLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const users = await fetchTenantUsers();
        if (cancelled) return;
        setTenantUsers(users);
        setUsersLoadError(null);
      } catch (err) {
        if (cancelled) return;
        setTenantUsers([]);
        setUsersLoadError(err instanceof Error ? err.message.trim() : 'Failed to load users');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const nameDuplicate = useMemo(
    () => isAgentNameTaken(state.agentName, existingAgentNames),
    [state.agentName, existingAgentNames],
  );

  const updateUser = (index: number, partial: Partial<StudioUser>) => {
    const users = state.users.map((user, i) => (i === index ? { ...user, ...partial } : user));
    patch({ users });
  };

  const selectTenantUser = (index: number, user: TenantUser | null) => {
    if (!user) {
      updateUser(index, { userId: undefined, name: '', email: undefined });
      return;
    }
    updateUser(index, {
      userId: user.user_id,
      name: tenantUserDisplayName(user),
      email: user.email?.trim() || undefined,
    });
  };

  const updateUserNameFreeText = (index: number, name: string) => {
    const matched = matchTenantUser(tenantUsers, name);
    updateUser(index, {
      name,
      userId: matched?.user_id,
      email: matched?.email?.trim() || undefined,
    });
  };

  const addUser = () => {
    patch({ users: [...state.users, { name: '', role: 'editor' }] });
  };

  const removeUser = (index: number) => {
    patch({ users: state.users.filter((_, i) => i !== index) });
  };

  const updateMetric = (index: number, value: string) => {
    const successMetrics = state.successMetrics.map((metric, i) => (i === index ? value : metric));
    patch({ successMetrics });
  };

  const addMetric = () => {
    if (state.successMetrics.length >= SUCCESS_METRICS_MAX) return;
    patch({ successMetrics: [...state.successMetrics, ''] });
  };

  const removeMetric = (index: number) => {
    const next = state.successMetrics.filter((_, i) => i !== index);
    patch({ successMetrics: next.length > 0 ? next : [''] });
  };

  const patternOptions = AGENT_PATTERN_OPTIONS.map(({ value, label, description }) => ({
    value,
    label: `${label} — ${description}`,
  }));

  const useTenantUserSelect = tenantUsers.length > 0;
  const canAddMetric = state.successMetrics.length < SUCCESS_METRICS_MAX;

  return (
    <StepShell
      title="Identity"
      subtitle="What this agent is, who it's for, and what pattern it follows."
    >
      <div style={fieldStack}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ width: '100%', minWidth: 0 }}>
            <label htmlFor="studio-agent-name" className="ui-text-field__label">
              Agent name
              <span aria-hidden style={{ color: 'var(--color-fg-error-primary, #d92d20)' }}>
                {' '}
                *
              </span>
            </label>
            <TextField
              id="studio-agent-name"
              aria-label="Agent name"
              placeholder="e.g. Tier-1 Support Copilot"
              value={state.agentName}
              onChange={(value) => patch({ agentName: value.slice(0, AGENT_NAME_MAX_LENGTH) })}
              isRequired
              hint={`${state.agentName.length}/${AGENT_NAME_MAX_LENGTH}`}
            />
          </div>
          {nameDuplicate ? (
            <p role="alert" style={errorTextStyle}>
              {AGENT_NAME_DUPLICATE_MESSAGE}
            </p>
          ) : null}
        </div>

        <StudioSelectField
          label="Categories"
          aria-label="Categories"
          placeholder="Select a category..."
          value={state.category}
          options={CATEGORY_OPTIONS}
          isRequired
          onChange={(category) =>
            patch({
              category,
              customCategory: category === 'other' ? state.customCategory : '',
            })
          }
        />
        {state.category === 'other' ? (
          <TextField
            label="Custom category"
            aria-label="Custom category"
            placeholder="Enter category name"
            value={state.customCategory}
            onChange={(customCategory) => patch({ customCategory })}
            isRequired
          />
        ) : null}

        <StudioTextArea
          label="Description"
          placeholder="What this agent does, in one or two sentences."
          value={state.agentDescription}
          onChange={(agentDescription) =>
            patch({ agentDescription: agentDescription.slice(0, DESCRIPTION_MAX_LENGTH) })
          }
          rows={3}
          maxLength={DESCRIPTION_MAX_LENGTH}
          showCount
        />

        <StudioIconPicker
          value={state.agentIcon}
          customIcons={state.customAgentIcons}
          onChange={(agentIcon) => patch({ agentIcon })}
          onUploaded={(customAgentIcons, agentIcon) => patch({ customAgentIcons, agentIcon })}
        />

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <span className="ui-text-field__label">Users</span>
          {usersLoadError ? (
            <p role="alert" style={errorTextStyle}>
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
                    <TextField
                      aria-label={index === 0 ? 'User name' : `User ${index + 1} name`}
                      placeholder="e.g. Maya Chen"
                      value={user.name}
                      onChange={(name) => updateUserNameFreeText(index, name)}
                    />
                  )}
                  <StudioSelectField
                    aria-label={index === 0 ? 'User role' : `User ${index + 1} role`}
                    value={user.role}
                    options={USER_ROLE_OPTIONS}
                    onChange={(role) => updateUser(index, { role: role as StudioUser['role'] })}
                  />
                  {showRemove ? (
                    <Button
                      type="button"
                      variant="tertiary"
                      size="sm"
                      aria-label={`Remove user ${index + 1}`}
                      onPress={() => removeUser(index)}
                      style={{
                        minWidth: 36,
                        padding: 8,
                        color: 'var(--color-text-tertiary, #94a3b8)',
                      }}
                    >
                      <CloseIcon />
                    </Button>
                  ) : null}
                </div>
                {duplicate ? (
                  <p role="alert" style={errorTextStyle}>
                    {USER_DUPLICATE_MESSAGE}
                  </p>
                ) : null}
              </div>
            );
          })}
          <div>
            <Button
              type="button"
              variant="link"
              size="sm"
              leadingIcon={PlusIcon}
              onPress={addUser}
              style={addLinkStyle}
            >
              Add user
            </Button>
          </div>
        </div>

        <div
          aria-hidden
          style={{
            height: 1,
            width: '100%',
            background: 'var(--color-border-secondary, #e5e7eb)',
          }}
        />

        <StudioTextArea
          label="Business goal"
          placeholder="e.g. Cut customer-support response time by 40% on tier-1 tickets"
          value={state.businessGoal}
          onChange={(businessGoal) =>
            patch({ businessGoal: businessGoal.slice(0, BUSINESS_GOAL_MAX_LENGTH) })
          }
          rows={2}
          maxLength={BUSINESS_GOAL_MAX_LENGTH}
          showCount
        />

        <TextField
          label="Target audience"
          placeholder="e.g. Tier-1 support agents handling billing tickets"
          value={state.targetAudience}
          onChange={(targetAudience) => patch({ targetAudience })}
        />

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <span className="ui-text-field__label">Success metrics</span>
          {state.successMetrics.map((metric, index) => (
            <div
              key={`studio-metric-${index}`}
              style={{
                display: 'grid',
                gridTemplateColumns: 'minmax(0, 1fr) auto',
                gap: 8,
                alignItems: 'end',
              }}
            >
              <TextField
                aria-label={index === 0 ? 'Success metric' : `Success metric ${index + 1}`}
                placeholder="e.g. Time-to-resolution -40%"
                value={metric}
                onChange={(value) => updateMetric(index, value)}
              />
              {state.successMetrics.length > 1 ? (
                <Button
                  type="button"
                  variant="tertiary"
                  size="sm"
                  aria-label={`Remove metric ${index + 1}`}
                  onPress={() => removeMetric(index)}
                  style={{
                    minWidth: 36,
                    padding: 8,
                    color: 'var(--color-text-tertiary, #94a3b8)',
                  }}
                >
                  <CloseIcon />
                </Button>
              ) : null}
            </div>
          ))}
          <div>
            <Button
              type="button"
              variant="link"
              size="sm"
              leadingIcon={PlusIcon}
              onPress={addMetric}
              isDisabled={!canAddMetric}
              style={{
                ...addLinkStyle,
                opacity: canAddMetric ? 1 : 0.45,
                cursor: canAddMetric ? 'pointer' : 'not-allowed',
              }}
            >
              Add metric
            </Button>
          </div>
        </div>

        <StudioSelectField
          label="Agent pattern"
          value={state.agentPattern}
          options={patternOptions}
          onChange={(agentPattern) =>
            patch({ agentPattern: agentPattern as StudioFormState['agentPattern'] })
          }
          hint={selectedPattern.helperText}
        />
      </div>
    </StepShell>
  );
};
