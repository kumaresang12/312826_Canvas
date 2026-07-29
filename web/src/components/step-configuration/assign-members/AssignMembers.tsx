import { Dropdown } from '@reinvention-ai/canvas-core';
import type { FC } from 'react';
import { useRef } from 'react';
import { FiAlertCircle, FiCalendar, FiCheck, FiSearch, FiTrash2 } from 'react-icons/fi';

import type { AssignMembersProps, MemberRole } from './shared';
import { getAvatarColor, getInitial, ROLE_OPTIONS } from './shared';
import { useAssignMembersData } from './useAssignMembersData';
import { useAssignMembersUI } from './useAssignMembersUI';
import { useCanPerform } from '../../../hooks/useCanPerform';
import { PROJECT_ACTIONS } from '../../../constants/projectActions';

const AssignMembers: FC<AssignMembersProps> = ({
  onMembersChange,
  taskMeta,
  onSaveSuccess,
  onRegisterSave,
  isTemplateReadOnly = false,
  isTemplateProjectRestricted = false,
}) => {
  const dropdownRef = useRef<HTMLDivElement>(null);
  const canCreateProject = useCanPerform(PROJECT_ACTIONS.CREATE);
  const {
    inputId,
    members,
    availableUsers,
    hasProjectContext,
    openCreateProjectConfiguration,
    updateMembers,
    handleRoleChange,
    handleRemove,
  } = useAssignMembersData({
    onMembersChange,
    taskMeta,
    onSaveSuccess,
    onRegisterSave,
  });

  const {
    query,
    setQuery,
    showDropdown,
    setShowDropdown,
    selectedIds,
    filteredUsers,
    toggleSelection,
    handleAdd,
    handleCancel,
    dateInputRef,
    handleDateInputChange,
    handleDateInputBlur,
    openDatePicker,
  } = useAssignMembersUI({
    members,
    availableUsers,
    onMembersChange: updateMembers,
    dropdownRef,
  });

  const teamMembers = members;
  const isProjectMissing = !hasProjectContext;

  return (
    <div className="flex flex-col bg-[var(--color-bg-white)] font-sans">
      <input
        ref={dateInputRef}
        type="date"
        onChange={handleDateInputChange}
        onBlur={handleDateInputBlur}
        className="fixed left-0 top-0 w-px h-px opacity-0"
        style={{ pointerEvents: 'auto' }}
      />

      <div className="flex flex-col">
        {isProjectMissing && (
          <div className="mb-3 flex items-center justify-between gap-3 rounded-[8px] border border-[var(--color-border-default)] bg-[var(--color-bg-muted)] px-3 py-2.5">
            <div className="flex items-center gap-2 text-body-sm text-[color:var(--color-text-primary)]">
              <FiAlertCircle className="h-4 w-4 text-[color:var(--color-text-secondary)]" />
              <span>Project creation is required to enable reassignment</span>
            </div>
            <button
              type="button"
              onClick={openCreateProjectConfiguration}
              disabled={isTemplateReadOnly || isTemplateProjectRestricted || !canCreateProject}
              className="inline-flex h-8 items-center gap-1 rounded-md bg-primary px-3 text-helper font-medium text-white transition-opacity hover:opacity-90"
            >
              Create Project
              <span aria-hidden>→</span>
            </button>
          </div>
        )}

        <div className="mb-3">
          <h3 className="text-body-sm font-semibold text-[color:var(--color-text-primary)]">
            Team Members ({teamMembers.length})
          </h3>
        </div>

        <div ref={dropdownRef} className="relative flex flex-col gap-1.5 mb-4">
          <label htmlFor={inputId} className="mt-1 mb-[0.1rem] text-helper font-medium text-text-secondary">
            Add Members
          </label>
          <div className="relative">
            <FiSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[color:var(--color-text-tertiary)]" />
            <input
              id={inputId}
              value={query}
              disabled={isProjectMissing || isTemplateReadOnly}
              onChange={(event) => {
                if (isProjectMissing) return;
                setQuery(event.target.value);
                if (event.target.value.trim() !== '') setShowDropdown(true);
              }}
              onFocus={() => {
                if (isProjectMissing) return;
                if (query.trim() !== '' || filteredUsers.length > 0) setShowDropdown(true);
              }}
              placeholder="Search by name or email"
              className="h-10 w-full rounded-md border border-[var(--color-border-default)] bg-[var(--color-bg-white)] pl-9 pr-3 text-sm text-[color:var(--color-text-primary)] placeholder:text-[color:var(--color-text-tertiary)] focus:outline-none focus:ring-1 focus:ring-[var(--color-border-focus)] disabled:cursor-not-allowed disabled:bg-[var(--color-bg-muted)] disabled:text-[var(--color-text-tertiary)]"
            />
          </div>

          {!isProjectMissing && showDropdown && (
            <div className="absolute top-full left-0 right-0 z-50 mt-1 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-white)] shadow-lg overflow-hidden">
              <div className="flex max-h-48 flex-col gap-1 overflow-y-auto p-2">
                {filteredUsers.length === 0 ? (
                  <div className="py-3 text-center text-body-sm text-[color:var(--color-text-secondary)]">
                    No users found
                  </div>
                ) : (
                  filteredUsers.map((user) => {
                    const isSelected = selectedIds.includes(user.id);
                    return (
                      <button
                        key={user.id}
                        type="button"
                        onClick={() => toggleSelection(user.id)}
                        className={`flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-body-sm transition-colors ${
                          isSelected
                            ? 'border border-[var(--color-border-default)] bg-[var(--color-bg-muted)]'
                            : 'border border-transparent bg-transparent hover:bg-[var(--color-bg-hover)]'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <div
                            className={`flex h-7 w-7 items-center justify-center rounded-full text-white text-xs font-medium ${getAvatarColor(user.id)}`}
                          >
                            {getInitial(user.name)}
                          </div>
                          <span className="text-body-sm text-[color:var(--color-text-primary)]">
                            {user.name}
                            <span className="font-normal text-[color:var(--color-text-secondary)]">
                              {user.email}
                            </span>
                          </span>
                        </span>
                        {isSelected && <FiCheck className="h-4 w-4 text-[var(--color-primary)]" />}
                      </button>
                    );
                  })
                )}
              </div>
              <div className="flex justify-end gap-2 border-t border-[var(--color-border-default)] bg-[var(--color-bg-white)] px-3 py-2">
                <button
                  type="button"
                  onClick={handleCancel}
                  className="px-3 py-1 text-body-sm text-[color:var(--color-text-secondary)] hover:text-[color:var(--color-text-primary)] transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleAdd}
                  disabled={selectedIds.length === 0}
                  className="rounded bg-[var(--color-primary)] px-4 py-1 text-sm font-medium text-white hover:bg-[var(--color-primary-hover)] disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                >
                  Add
                </button>
              </div>
            </div>
          )}
        </div>

        {teamMembers.length > 0 && (
          <div className="flex flex-col gap-2">
            {teamMembers.map((member) => (
              <div
                key={member.id}
                className="flex items-center justify-between gap-4 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-white)] px-4 py-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white text-sm font-medium ${getAvatarColor(member.id)}`}
                  >
                    {getInitial(member.name)}
                  </div>
                  <div className="min-w-0 flex flex-col">
                    <span className="text-body-sm font-semibold text-[color:var(--color-text-primary)] truncate">
                      {member.name}
                    </span>
                    <span className="text-helper text-[color:var(--color-text-secondary)] truncate">
                      {member.email}
                    </span>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <div className="min-w-[110px]">
                    <Dropdown
                      options={ROLE_OPTIONS}
                      size="sm"
                      value={member.role}
                      onChange={(value) => handleRoleChange(member.id, value as MemberRole)}
                      className="w-full"
                      placeholder="Select Role"
                      disabled={isProjectMissing}
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isProjectMissing}
                      aria-label={`Set due date for ${member.name}`}
                      onClick={(event) => openDatePicker(event, member)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-text-secondary transition-colors hover:bg-[var(--color-bg-muted-alt)] hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent"
                    >
                      <FiCalendar className="h-4 w-4" />
                    </button>
                  </div>
                  <button
                    type="button"
                    disabled={isProjectMissing}
                    onClick={() => handleRemove(member.id)}
                    aria-label={`Remove ${member.name}`}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md text-text-secondary transition-colors hover:bg-[var(--color-bg-muted-alt)] hover:text-danger disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent disabled:hover:text-text-secondary"
                  >
                    <FiTrash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default AssignMembers;
