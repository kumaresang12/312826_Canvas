import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useGetModels, ModelItemFromApi } from '../api/session-api';

const MODEL_OPTIONS = [
  { id: 'auto', label: 'Auto', value: 'Auto' },
  { id: 'opus-4-6', label: 'Opus 4.6', value: 'Opus 4.6' },
  { id: 'sonnet-4-6', label: 'Sonnet 4.6', value: 'Sonnet 4.6' },
  { id: 'haiku-4-5', label: 'Haiku 4.5', value: 'Haiku 4.5' },
];

type ModelOption = { id: string; label: string; value: string };

const DROPDOWN_MAX_HEIGHT = 320;
const GAP = 4;

export interface BrainModelMenuProps {
  /** Currently selected model value */
  value: string;
  onChange: (value: string) => void;
  /** Intelligent Digital Brain toggle (off = grey, on = teal) */
  intelligentDigitalBrain?: boolean;
  onIntelligentDigitalBrainChange?: (on: boolean) => void;
  /** Reinvention Brain toggle (on by default in design) */
  reinventionBrain?: boolean;
  onReinventionBrainChange?: (on: boolean) => void;
  disabled?: boolean;
  className?: string;
  /** Preferred placement; 'auto' chooses based on viewport space */
  dropdownDirection?: 'above' | 'below' | 'auto';
}

export const BrainModelMenu: React.FC<BrainModelMenuProps> = ({
  value,
  onChange,
  intelligentDigitalBrain = false,
  onIntelligentDigitalBrainChange,
  reinventionBrain = true,
  onReinventionBrainChange,
  disabled = false,
  className = '',
  dropdownDirection = 'auto',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [position, setPosition] = useState<{
    top?: number;
    bottom?: number;
    left: number;
    width: number;
  } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const [options, setOptions] = useState<ModelOption[]>(MODEL_OPTIONS);
  const fetchModels = useGetModels();

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const data: ModelItemFromApi[] = await fetchModels();
        if (!mounted || !data) return;

        const mapped = data.map((item) => {
          if (typeof item === 'string') {
            return { id: item, label: item, value: item };
          }
          return {
            id: item.id ?? String(item.value ?? item.label ?? ''),
            label: item.label ?? item.value ?? item.id ?? '',
            value: item.value ?? item.id ?? item.label ?? '',
          };
        }).filter((o) => o.value);

        if (mapped.length) setOptions(mapped);
      } catch (e) {
        // Keep fallback options on error
        console.error('Error fetching models for BrainModelMenu:', e);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [fetchModels]);

  const selectedLabel = value
    ? (options.find((o) => o.value === value)?.label ?? value)
    : 'Model';

  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const viewportHeight = window.innerHeight;
    const spaceBelow = viewportHeight - rect.bottom - GAP;
    const useAbove =
      dropdownDirection === 'above' ||
      (dropdownDirection === 'auto' && spaceBelow < DROPDOWN_MAX_HEIGHT);

    if (useAbove) {
      setPosition({
        bottom: viewportHeight - rect.top + GAP,
        left: rect.left,
        width: Math.max(rect.width, 220),
      });
    } else {
      setPosition({
        top: rect.bottom + GAP,
        left: rect.left,
        width: Math.max(rect.width, 220),
      });
    }
  }, [dropdownDirection]);

  useLayoutEffect(() => {
    if (isOpen) {
      updatePosition();
    } else {
      setPosition(null);
    }
  }, [isOpen, updatePosition]);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        triggerRef.current?.contains(e.target as Node) ||
        panelRef.current?.contains(e.target as Node)
      )
        return;
      setIsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const handleTriggerClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (disabled) return;
    if (!isOpen && triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      const viewportHeight = window.innerHeight;
      const spaceBelow = viewportHeight - rect.bottom - GAP;
      const useAbove =
        dropdownDirection === 'above' ||
        (dropdownDirection === 'auto' && spaceBelow < DROPDOWN_MAX_HEIGHT);
      if (useAbove) {
        setPosition({
          bottom: viewportHeight - rect.top + GAP,
          left: rect.left,
          width: Math.max(rect.width, 220),
        });
      } else {
        setPosition({
          top: rect.bottom + GAP,
          left: rect.left,
          width: Math.max(rect.width, 220),
        });
      }
    }
    setIsOpen((prev) => !prev);
  };

  const panel = isOpen && position && (
    <div
      ref={panelRef}
      className="brain-model-menu__panel"
      style={{
        position: 'fixed',
        ...(position.top !== undefined ? { top: `${position.top}px` } : {}),
        ...(position.bottom !== undefined ? { bottom: `${position.bottom}px` } : {}),
        left: `${position.left}px`,
        minWidth: `${position.width}px`,
        maxWidth: '400px',
      }}
      role="dialog"
      aria-label="Model and brain options"
    >
      {/* Reinvention Integration hub - first (before options) */}
      <div className="brain-model-menu__toggles">
        <div className="brain-model-menu__toggle-row">
          <span className="brain-model-menu__toggle-label">Reinvention Integration Hub</span>
          <button
            type="button"
            role="switch"
            aria-checked={reinventionBrain}
            className={`brain-model-menu__switch ${reinventionBrain ? 'brain-model-menu__switch--on' : ''}`}
            onClick={() => {
              const nextReinvention = !reinventionBrain;
              onReinventionBrainChange?.(nextReinvention);
              onIntelligentDigitalBrainChange?.(!nextReinvention);
              if (nextReinvention) {
                onChange('Auto');
              } else {
                onChange('');
              }
            }}
          >
            <span className="brain-model-menu__switch-thumb" />
          </button>
        </div>
      </div>

      {/* Options for Integration hub - greyed out when Intelligent Digital Brain is on */}
      <div className="brain-model-menu__list">
        {options.map((option) => {
          const isSelected = !intelligentDigitalBrain && value === option.value;
          const isOptionDisabled = intelligentDigitalBrain || option.value !== 'Auto';
          return (
            <button
              key={option.id}
              type="button"
              disabled={isOptionDisabled}
              className={`brain-model-menu__option ${isSelected ? 'brain-model-menu__option--selected' : ''} ${isOptionDisabled ? 'brain-model-menu__option--disabled' : ''}`}
              onClick={() => {
                if (!isOptionDisabled) onChange(option.value);
              }}
            >
              <span
                className={
                  isSelected
                    ? 'brain-model-menu__option-label'
                    : 'brain-model-menu__option-label brain-model-menu__option-label--muted'
                }
              >
                {option.label}
              </span>
              {isSelected && (
                <svg
                  className="brain-model-menu__check"
                  width="16"
                  height="16"
                  viewBox="0 0 16 16"
                  fill="none"
                  aria-hidden
                >
                  <path
                    d="M13 4L6 11L3 8"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              )}
            </button>
          );
        })}
      </div>

      {/* Separator between options and Intelligent Digital Brain */}
      <div className="brain-model-menu__separator" role="separator" />

      {/* Intelligent Digital Brain - at bottom */}
      <div className="brain-model-menu__toggles">
        <div className="brain-model-menu__toggle-row">
          <span className="brain-model-menu__toggle-label brain-model-menu__toggle-label--muted">
            Intelligent Digital Brain
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={intelligentDigitalBrain}
            className={`brain-model-menu__switch ${intelligentDigitalBrain ? 'brain-model-menu__switch--on' : ''}`}
            onClick={() => {
              const nextIntelligent = !intelligentDigitalBrain;
              onIntelligentDigitalBrainChange?.(nextIntelligent);
              onReinventionBrainChange?.(!nextIntelligent);
              if (nextIntelligent) {
                onChange('');
              } else {
                onChange('Auto');
              }
            }}
          >
            <span className="brain-model-menu__switch-thumb" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className={`brain-model-menu ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        aria-disabled={disabled}
        disabled={disabled}
        tabIndex={disabled ? -1 : 0}
        className="brain-model-menu__trigger"
        onClick={handleTriggerClick}
      >
        <span className="brain-model-menu__trigger-label">{selectedLabel}</span>
        <svg
          className={`brain-model-menu__trigger-chevron ${isOpen ? 'brain-model-menu__trigger-chevron--open' : ''}`}
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {createPortal(panel, document.body)}
    </div>
  );
};

export default BrainModelMenu;
