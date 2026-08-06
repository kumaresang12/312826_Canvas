import React, { useEffect, useMemo, useState } from 'react';
import {
  fetchTenantUsers,
  tenantUserDisplayName,
  type TenantUser,
} from '../../../api/users';
import type { StudioFormState, StudioUser } from '../../../types/studio';
import {
  AGENT_PATTERN_OPTIONS,
  KNOWN_AGENT_NAMES,
  SUCCESS_METRICS_MAX,
  isAgentNameTaken,
} from '../../../types/studio';
import { StepShell } from './StepShell';
import { IdentityBasicsSection } from './identity/IdentityBasicsSection';
import { IdentityGoalsSection } from './identity/IdentityGoalsSection';
import { IdentityUsersSection } from './identity/IdentityUsersSection';
import { matchTenantUser } from './identity/helpers';
import { identityFieldStack } from './identity/styles';

export type IdentityStepProps = {
  state: StudioFormState;
  onStateChange: (state: StudioFormState) => void;
  /** Registered agent names for uniqueness (API later). */
  existingAgentNames?: readonly string[];
};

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
      <div style={identityFieldStack}>
        <IdentityBasicsSection state={state} patch={patch} nameDuplicate={nameDuplicate} />
        <IdentityUsersSection
          state={state}
          tenantUsers={tenantUsers}
          usersLoadError={usersLoadError}
          useTenantUserSelect={useTenantUserSelect}
          updateUser={updateUser}
          selectTenantUser={selectTenantUser}
          updateUserNameFreeText={updateUserNameFreeText}
          addUser={addUser}
          removeUser={removeUser}
        />
        <IdentityGoalsSection
          state={state}
          patch={patch}
          selectedPatternHelperText={selectedPattern.helperText}
          patternOptions={patternOptions}
          canAddMetric={canAddMetric}
          updateMetric={updateMetric}
          addMetric={addMetric}
          removeMetric={removeMetric}
        />
      </div>
    </StepShell>
  );
};
