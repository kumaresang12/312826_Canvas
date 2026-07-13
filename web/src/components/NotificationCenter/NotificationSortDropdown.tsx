import { useState, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import sortIcon from '../../icons/sort.png';
import type { NotificationSortOption } from '../../types/notifications';

const SORT_OPTION_KEYS: { value: NotificationSortOption; key: string }[] = [
  { value: 'newest_first', key: 'sort?.newestFirst' },
  { value: 'oldest_first', key: 'sort?.oldestFirst' },
];

interface NotificationSortDropdownProps {
  value: NotificationSortOption;
  onChange: (value: NotificationSortOption) => void;
  /** Called when the sort menu is opened (e.g. close filter popover in parent). */
  onMenuOpen?: () => void;
}

export function NotificationSortDropdown({ value, onChange, onMenuOpen }: NotificationSortDropdownProps) {
  const { t } = useTranslation('notifications');
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => {
          setOpen((prev) => {
            const next = !prev;
            if (next) onMenuOpen?.();
            return next;
          });
        }}
        className="notification-center-action-btn h-10 w-10 flex items-center justify-center rounded-lg text-[var(--color-icon-default)] hover:opacity-90"
        aria-label={t('panel?.sortAria')}
        aria-expanded={open}
      >
        <img src={sortIcon} alt="" width={18} height={18} className="object-contain" />
      </button>
      {open && (
        <div
          className="absolute right-0 top-full mt-1 py-1 min-w-[200px] bg-[var(--color-bg-white)] border border-[var(--color-border-default)] rounded-lg shadow-dropdown z-dropdown"
          role="listbox"
        >
          <p className="px-3 py-2 text-notification-caption font-medium text-[var(--color-text-tertiary)] uppercase">
            {t('sort?.title')}
          </p>
          {SORT_OPTION_KEYS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => {
                onChange(opt.value);
                setOpen(false);
              }}
              className="w-full px-3 py-2 text-left text-notification-body text-[var(--color-text-primary)] hover:bg-bg-hover flex items-center justify-between"
              role="option"
              aria-selected={value === opt.value}
            >
              {t(opt.key)}
              {value === opt.value && (
                <span className="text-[var(--color-accent-teal)]" aria-hidden>✓</span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
