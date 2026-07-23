import React from 'react';
import { useTranslation } from 'react-i18next';

const LANGUAGES: { code: string; label: string }[] = [
  { code: 'en', label: 'EN' },
  { code: 'fr', label: 'FR' },
];

/**
 * Compact language-switcher for the AppSidebar nav rail.
 * Demonstrates the consumer-side i18n pattern: import the i18next instance
 * from react-i18next context and call changeLanguage() — no prop drilling needed.
 */
export const LanguageSwitcher: React.FC = () => {
  const { i18n } = useTranslation('canvas-shell');
  const current = i18n.language;

  return (
    <div
      className="flex items-center gap-1 px-3 py-2"
      role="group"
      aria-label="Language switcher"
    >
      {LANGUAGES.map(({ code, label }) => {
        const isActive = current === code;
        return (
          <button
            key={code}
            onClick={() => void i18n.changeLanguage(code)}
            aria-pressed={isActive}
            aria-label={`Switch to ${label}`}
            className={[
              'rounded px-2 py-0.5 text-xs font-semibold transition-colors',
              isActive
                ? 'bg-[var(--color-bg-brand-solid)] text-[var(--color-text-white)]'
                : 'text-[var(--color-text-tertiary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-secondary)]',
            ].join(' ')}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
};
