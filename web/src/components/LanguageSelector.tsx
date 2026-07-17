import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { HiOutlineGlobeAlt } from 'react-icons/hi2';

import { useLocale } from '../contexts/LocaleProvider';
import type { AppLocale } from '../i18n/types';

type MenuPosition = {
  top: number;
  right: number;
};

const LanguageSelector: React.FC = () => {
  const { t } = useTranslation('common');
  const { locale, setLocale, supportedLocales } = useLocale();
  const [isOpen, setIsOpen] = useState(false);
  const [menuPosition, setMenuPosition] = useState<MenuPosition>({ top: 0, right: 0 });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);

  const updateMenuPosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) {
      return;
    }

    const rect = trigger.getBoundingClientRect();
    setMenuPosition({
      top: rect.bottom + 8,
      right: window.innerWidth - rect.right,
    });
  }, []);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    updateMenuPosition();

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        !triggerRef.current?.contains(target) &&
        !menuRef.current?.contains(target)
      ) {
        setIsOpen(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    const handleLayoutChange = () => {
      updateMenuPosition();
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleEscape);
    window.addEventListener('resize', handleLayoutChange);
    window.addEventListener('scroll', handleLayoutChange, true);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleEscape);
      window.removeEventListener('resize', handleLayoutChange);
      window.removeEventListener('scroll', handleLayoutChange, true);
    };
  }, [isOpen, updateMenuPosition]);

  const handleSelect = (nextLocale: AppLocale) => {
    setLocale(nextLocale);
    setIsOpen(false);
  };

  const formatLocaleLabel = (option: AppLocale): string => {
    const translatedName = t(`language?.${option}`);
    // Some locale files include extra clarifiers in parentheses; drop them so
    // every option renders uniformly as CODE (Language Name).
    const normalizedName = String(translatedName).replace(/\s*\([^)]*\)\s*$/, '');
    return `${option.toUpperCase()} (${normalizedName})`;
  };

  const menu = isOpen ? (
    <ul
      ref={menuRef}
      role="listbox"
      aria-label={t('language?.label')}
      className="fixed z-[var(--z-popover)] min-w-[10rem] rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-white)] py-[var(--spacing-2xs)] shadow-[0_4px_6px_-1px_rgb(0_0_0_/_0.1),0_2px_4px_-2px_rgb(0_0_0_/_0.1)]"
      style={{ top: menuPosition.top, right: menuPosition.right }}
    >
      {supportedLocales.map((option) => {
        const isSelected = option === locale;
        return (
          <li key={option} role="option" aria-selected={isSelected}>
            <button
              type="button"
              className={`w-full px-[var(--spacing-md)] py-[var(--spacing-xs)] text-left text-[length:var(--font-size-body-sm)] transition-colors duration-200 ${
                isSelected
                  ? 'font-medium text-[var(--color-text-primary)] bg-[var(--color-bg-muted)]'
                  : 'font-normal text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-muted)] hover:text-[var(--color-text-primary)]'
              }`}
              onClick={() => handleSelect(option)}
            >
              {formatLocaleLabel(option)}
            </button>
          </li>
        );
      })}
    </ul>
  ) : null;

  return (
    <div className="relative flex items-center">
      <button
        ref={triggerRef}
        type="button"
        className="inline-flex h-[var(--size-header-action-button)] items-center gap-[var(--spacing-xs)] text-[var(--color-text-secondary)] hover:text-accent-teal transition-colors duration-200 text-[length:var(--font-size-body-sm)] font-medium leading-none"
        aria-label={t('language?.select')}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={() => {
          setIsOpen((prev) => {
            const next = !prev;
            if (next) {
              requestAnimationFrame(updateMenuPosition);
            }
            return next;
          });
        }}
      >
        <HiOutlineGlobeAlt className="w-4 h-4" aria-hidden="true" />
        <span className="uppercase">{locale}</span>
      </button>

      {menu && createPortal(menu, document.body)}
    </div>
  );
};

export default LanguageSelector;
