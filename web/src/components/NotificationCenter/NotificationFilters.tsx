import React from 'react';

import type { NotificationPriority } from '../../types/notifications';

interface NotificationFiltersProps {
  projectOptions: { id: string; name: string }[];
  selectedProjectIds: string[];
  selectedPriorities: NotificationPriority[];
  selectedStatusRead: boolean;
  selectedStatusUnread: boolean;
  onStatusReadChange: (checked: boolean) => void;
  onStatusUnreadChange: (checked: boolean) => void;
  onProjectToggle: (id: string) => void;
  onPriorityToggle: (priority: NotificationPriority) => void;
  onClearAll: () => void;
  onApply: () => void;
  activeCount: number;
}

const PRIORITY_OPTIONS: NotificationPriority[] = ['High', 'Medium', 'Low'];

export function NotificationFilters({
  projectOptions,
  selectedProjectIds,
  selectedPriorities,
  selectedStatusRead,
  selectedStatusUnread,
  onStatusReadChange,
  onStatusUnreadChange,
  onProjectToggle,
  onPriorityToggle,
  onClearAll,
  onApply,
  activeCount,
}: NotificationFiltersProps) {
  return (
    <div
      className="w-[240px] sm:w-[260px] bg-[var(--color-bg-white)] border border-[var(--color-border-default)] rounded-lg shadow-dropdown p-4"
      role="dialog"
      aria-label="Filter notifications"
    >
      <h3 className="text-notification-body font-semibold text-[var(--color-text-primary)] mb-3">Filters</h3>

      <div className="mb-4">
          <p className="text-notification-caption font-medium text-[var(--color-text-tertiary)] uppercase tracking-wide mb-2">
            Projects
          </p>
          <div className="space-y-2">
            {projectOptions.map((p) => (
              <label key={p.id} className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={selectedProjectIds.includes(p.id)}
                  onChange={() => onProjectToggle(p.id)}
                  className="rounded border-[var(--color-border-default)] text-[var(--color-accent-teal)] focus:ring-border-focus"
                />
                <span className="text-notification-body text-[var(--color-text-primary)]">{p.name}</span>
              </label>
            ))}
          </div>
      </div>

      <div className="mb-4">
        <p className="text-notification-caption font-medium text-[var(--color-text-tertiary)] uppercase tracking-wide mb-2">
          Type
        </p>
        <div className="space-y-2">
          {PRIORITY_OPTIONS.map((t) => (
            <label key={t} className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={selectedPriorities.includes(t)}
                onChange={() => onPriorityToggle(t)}
                className="rounded border-[var(--color-border-default)] text-[var(--color-accent-teal)] focus:ring-border-focus"
              />
              <span className="text-notification-body text-[var(--color-text-primary)]">{t}</span>
            </label>
          ))}
        </div>
      </div>

      <div className="mb-4">
        <p className="text-notification-caption font-medium text-[var(--color-text-tertiary)] uppercase tracking-wide mb-2">
          Status
        </p>
        <div className="space-y-2">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={selectedStatusRead}
              onChange={() => onStatusReadChange(!selectedStatusRead)}
              className="rounded border-[var(--color-border-default)] text-[var(--color-accent-teal)] focus:ring-border-focus"
            />
            <span className="text-notification-body text-[var(--color-text-primary)]">Read</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={selectedStatusUnread}
              onChange={() => onStatusUnreadChange(!selectedStatusUnread)}
              className="rounded border-[var(--color-border-default)] text-[var(--color-accent-teal)] focus:ring-border-focus"
            />
            <span className="text-notification-body text-[var(--color-text-primary)]">Unread</span>
          </label>
        </div>
      </div>

      <div className="flex gap-2 pt-2 border-t border-[var(--color-border-default)]">
        <button
          type="button"
          onClick={onClearAll}
          className="flex-1 py-2 text-notification-body text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
        >
          Clear All
        </button>
        <button
          type="button"
          onClick={onApply}
          className="flex-1 py-2 text-notification-body font-medium rounded-md bg-[var(--color-accent-teal)] text-[var(--color-white)] hover:opacity-90"
        >
          Apply{activeCount > 0 ? ` (${activeCount})` : ''}
        </button>
      </div>
    </div>
  );
}
