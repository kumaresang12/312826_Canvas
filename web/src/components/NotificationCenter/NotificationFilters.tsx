import React from 'react';
import { useTranslation } from 'react-i18next';

interface NotificationFiltersProps {
  projectOptions: { id: string; name: string }[];
  selectedProjectIds: string[];
  selectedStatusRead: boolean;
  selectedStatusUnread: boolean;
  onStatusReadChange: (checked: boolean) => void;
  onStatusUnreadChange: (checked: boolean) => void;
  onProjectToggle: (id: string) => void;
  onClearAll: () => void;
  onApply: () => void;
  activeCount: number;
}

export function NotificationFilters({
  projectOptions,
  selectedProjectIds,
  selectedStatusRead,
  selectedStatusUnread,
  onStatusReadChange,
  onStatusUnreadChange,
  onProjectToggle,
  onClearAll,
  onApply,
  activeCount,
}: NotificationFiltersProps) {
  const { t } = useTranslation('notifications');

  return (
    <div
      className="w-[240px] sm:w-[260px] bg-[var(--color-bg-white)] border border-[var(--color-border-default)] rounded-lg shadow-dropdown p-4"
      role="dialog"
      aria-label={t('filters?.dialogAria')}
    >
      <h3 className="text-notification-body font-semibold text-[var(--color-text-primary)] mb-3">{t('filters?.title')}</h3>

      <div className="mb-4">
          <p className="text-notification-caption font-medium text-[var(--color-text-tertiary)] uppercase tracking-wide mb-2">
            {t('filters?.projects')}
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
          {t('filters?.status')}
        </p>
        <div className="space-y-2">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={selectedStatusRead}
              onChange={() => onStatusReadChange(!selectedStatusRead)}
              className="rounded border-[var(--color-border-default)] text-[var(--color-accent-teal)] focus:ring-border-focus"
            />
            <span className="text-notification-body text-[var(--color-text-primary)]">{t('filters?.read')}</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={selectedStatusUnread}
              onChange={() => onStatusUnreadChange(!selectedStatusUnread)}
              className="rounded border-[var(--color-border-default)] text-[var(--color-accent-teal)] focus:ring-border-focus"
            />
            <span className="text-notification-body text-[var(--color-text-primary)]">{t('filters?.unread')}</span>
          </label>
        </div>
      </div>

      <div className="flex gap-2 pt-2 border-t border-[var(--color-border-default)]">
        <button
          type="button"
          onClick={onClearAll}
          className="flex-1 py-2 text-notification-body text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
        >
          {t('filters?.clearAll')}
        </button>
        <button
          type="button"
          onClick={onApply}
          className="flex-1 py-2 text-notification-body font-medium rounded-md bg-[var(--color-accent-teal)] text-[var(--color-white)] hover:opacity-90"
        >
          {t('filters?.apply')}{activeCount > 0 ? ` (${activeCount})` : ''}
        </button>
      </div>
    </div>
  );
}
