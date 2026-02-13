import { IconButton, Input } from '@reinvention-ai/canvas-core';
import type { FC } from 'react';
import { useEffect, useId, useMemo, useState } from 'react';
import { FiCheck, FiSearch } from 'react-icons/fi';
import { IoFilter } from 'react-icons/io5';

import type { StrategyFlowStep, StrategyFlowStepUser } from '../utils/journeyFlowTypes';

const MOCK_USERS = [
  { id: 'u1', name: 'Rachel Lynn' },
  { id: 'u2', name: 'Kaylynn Saris' },
  { id: 'u3', name: 'Martin Hogger' },
];

const AVATAR_STYLES: Record<string, string> = {
  u1: 'bg-accent-teal-pale border-accent-teal text-text-primary',
  u2: 'bg-warning-light border-warning text-warning-text',
  u3: 'bg-info-light border-info text-info-text',
};

const getAvatarClasses = (userId: string) =>
  AVATAR_STYLES[userId] ?? 'bg-bg-muted border-border-default text-text-secondary';

const getInitials = (name: string) => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '';
  const first = parts[0]?.[0] ?? '';
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : (parts[0]?.[1] ?? '');
  return `${first}${last}`.toUpperCase();
};

const stepUserSelectionStore: Record<string, string[]> = {};

const getStepUserIds = (currentStep?: StrategyFlowStep | null) =>
  currentStep?.users?.map((user) => user.id) ?? [];

const getStoredSelection = (currentStep?: StrategyFlowStep | null) => {
  if (!currentStep?.id) return [];
  return stepUserSelectionStore[currentStep.id] ?? getStepUserIds(currentStep);
};

const buildUsersFromIds = (userIds: string[]): StrategyFlowStepUser[] =>
  userIds.map((id) => {
    const match = MOCK_USERS.find((user) => user.id === id);
    return match ? { ...match } : { id, name: id };
  });

interface StepUsersProps {
  step?: StrategyFlowStep | null;
  onUpdateUsers?: (users: StrategyFlowStepUser[]) => void;
}

const StepUsers: FC<StepUsersProps> = ({ step, onUpdateUsers }) => {
  const [query, setQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>(() => getStoredSelection(step));
  const inputId = useId();

  useEffect(() => {
    setSelectedIds(getStoredSelection(step));
  }, [step?.id]);

  const filteredUsers = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return MOCK_USERS;
    return MOCK_USERS.filter((user) => user.name.toLowerCase().includes(term));
  }, [query]);

  const toggleUser = (id: string) => {
    setSelectedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id];
      const updatedUsers = buildUsersFromIds(next);
      onUpdateUsers?.(updatedUsers);
      return next;
    });
  };

  return (
    <div className="flex flex-col gap-spacing-md">
      <div className="flex items-end gap-spacing-sm">
        <div className="flex-1">
          <Input
            id={inputId}
            label="Add Users"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search"
            aria-label="Search users"
            startIcon={<FiSearch className="h-4 w-4" />}
            className="w-full h-10 py-0 focus:ring-offset-0"
          />
        </div>
        <IconButton
          icon={IoFilter}
          iconSize={20}
          aria-label="Filter users"
          size="xl"
          variant="outlined"
          color="primary"
          shape="rounded"
          className="!border-border-default !bg-bg-default !text-text-secondary hover:!bg-bg-hover"
        />
      </div>

      <div className="flex flex-col gap-spacing-sm">
        {filteredUsers.length === 0 ? (
          <div className="rounded-lg border border-border-default bg-bg-default py-spacing-md text-center text-body-sm text-text-secondary">
            No users found
          </div>
        ) : (
          filteredUsers.map((user) => {
            const isSelected = selectedIds.includes(user.id);
            return (
              <button
                key={user.id}
                type="button"
                onClick={() => toggleUser(user.id)}
                className={`flex w-full items-center justify-between rounded-md border px-spacing-md py-spacing-sm text-left transition-colors ${
                  isSelected
                    ? 'border-border-default bg-bg-muted font-medium'
                    : 'border-border-default bg-bg-default hover:bg-bg-hover'
                }`}
              >
                <span className="flex items-center gap-spacing-sm">
                  <span
                    className={`flex h-8 w-8 items-center justify-center rounded-full border text-body-sm font-medium ${getAvatarClasses(
                      user.id
                    )}`}
                  >
                    {getInitials(user.name)}
                  </span>
                  <span className="text-body-md text-text-primary">{user.name}</span>
                </span>
                {isSelected ? (
                  <span
                    className="flex h-6 w-6 items-center justify-center rounded-full border border-text-primary bg-text-primary text-text-inverse"
                    aria-hidden="true"
                  >
                    <FiCheck className="h-4 w-4" />
                  </span>
                ) : (
                  <span className="h-6 w-6" aria-hidden="true" />
                )}
              </button>
            );
          })
        )}
      </div>
    </div>
  );
};

export default StepUsers;
