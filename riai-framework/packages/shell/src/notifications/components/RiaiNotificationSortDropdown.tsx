import { useState, useRef, useEffect } from 'react';
import type { RiaiNotificationSortOption } from '../types/riai-notifications';

const SORT_OPTIONS: { value: RiaiNotificationSortOption; label: string }[] = [
  { value: 'newest_first', label: 'Newest First' },
  { value: 'oldest_first', label: 'Oldest First' },
];

export const sortToLabel: Record<RiaiNotificationSortOption, string> = Object.fromEntries(
  SORT_OPTIONS.map((o) => [o.value, o.label]),
) as Record<RiaiNotificationSortOption, string>;

interface RiaiNotificationSortDropdownProps {
  value: RiaiNotificationSortOption;
  onChange: (value: RiaiNotificationSortOption) => void;
  onMenuOpen?: () => void;
}

export function RiaiNotificationSortDropdown({
  value,
  onChange,
  onMenuOpen,
}: RiaiNotificationSortDropdownProps) {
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
        aria-label="Sort notifications"
        aria-expanded={open}
      >
        {/* Sort icon — two lines of descending length */}
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
          <path d="M3 6h18M3 12h12M3 18h6" />
        </svg>
      </button>
      {open && (
        <div
          className="absolute right-0 top-full mt-1 py-1 min-w-[200px] bg-[var(--color-bg-white)] border border-[var(--color-border-default)] rounded-lg shadow-dropdown z-dropdown"
          role="listbox"
        >
          <p className="px-3 py-2 text-notification-caption font-medium text-[var(--color-text-tertiary)] uppercase">
            Sort by
          </p>
          {SORT_OPTIONS.map((opt) => (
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
              {opt.label}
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
