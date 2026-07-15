import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { fetchIhModels } from '../api/session-api';
import { usePlaygroundDashboardStore } from '@/stores';

const MODEL_OPTIONS = [
  { id: 'auto', labelKey: 'brainModel?.models?.auto', value: 'auto', comingSoon: true },
  { id: 'sonnet-4-6', labelKey: 'brainModel?.models?.sonnet46', value: 'sonnet-4-6', comingSoon: true },
  { id: 'qwen?.qwen3-next-80b-a3b', labelKey: 'brainModel?.models?.qwen3Next80b', value: 'qwen?.qwen3-next-80b-a3b', comingSoon: true },
  { id: 'gpt-4o', labelKey: 'brainModel?.models?.gpt4o', value: 'gpt-4o', comingSoon: true },
  { id: 'gemini-2?.5-pro', labelKey: 'brainModel?.models?.gemini25Pro', value: 'gemini-2?.5-pro', comingSoon: true },
  { id: 'gemini-1?.5-ultra', labelKey: 'brainModel?.models?.gemini15Ultra', value: 'gemini-1?.5-ultra', comingSoon: true },
  { id: 'bedrock-claude-haiku-4-5', labelKey: 'brainModel?.models?.claudeHaiku45', value: 'bedrock-claude-haiku-4-5', comingSoon: true },
  { id: 'bedrock-claude-sonnet-4-5', labelKey: 'brainModel?.models?.claudeSonnet45', value: 'bedrock-claude-sonnet-4-5', comingSoon: true },
  { id: 'claude-sonnet-3?.7', labelKey: 'brainModel?.models?.claudeSonnet37', value: 'claude-sonnet-3?.7', comingSoon: true },
  { id: 'gpt-4o-mini', labelKey: 'brainModel?.models?.gpt4oMini', value: 'gpt-4o-mini', comingSoon: true },
  { id: 'vertex-gemini-3?.1-flash-lite', labelKey: 'brainModel?.models?.vertexGemini31FlashLite', value: 'vertex-gemini-3?.1-flash-lite', comingSoon: true },
  { id: 'bedrock-claude-opus-4-7', labelKey: 'brainModel?.models?.claudeOpus47', value: 'bedrock-claude-opus-4-7', comingSoon: true },
  { id: 'gpt-5-mini', labelKey: 'brainModel?.models?.gpt5Mini', value: 'gpt-5-mini', comingSoon: true },
  { id: 'gpt-5?.5', labelKey: 'brainModel?.models?.gpt55', value: 'gpt-5?.5', comingSoon: true },
];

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
  const { t } = useTranslation('chat');
  const [isOpen, setIsOpen] = useState(false);
  const [position, setPosition] = useState<{
    top?: number;
    bottom?: number;
    left: number;
    width: number;
  } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const selectedOption = MODEL_OPTIONS.find((o) => o.value === value);
  const selectedLabel = value
    ? (selectedOption ? t(selectedOption.labelKey) : value)
    : t('brainModel?.auto');
  const agentList = usePlaygroundDashboardStore((s) => s.agentList);
  const [availableModelIds, setAvailableModelIds] = useState<string[]>([]);
  const [isLoadingModels, setIsLoadingModels] = useState(true);

  useEffect(() => {
    let mounted = true;
    if (agentList.length === 0) {
      fetchIhModels()
        .then((res) => {
          if (!mounted) return;
          const items: Array<string | { id?: string; object?: string }> =
            Array.isArray(res)
              ? res
              : ((res as { data?: Array<{ id?: string; object?: string }> })?.data ?? []);
          const ids = items
            .map((it) => (typeof it === "string" ? it : (it?.id ?? "")))
            .filter(Boolean);
          setAvailableModelIds(ids);
          usePlaygroundDashboardStore.getState().setListAgent(ids);
        })
        .catch(() => {
          // ignore fetch errors; leave options unchanged
        })
        .finally(() => {
          if (mounted) setIsLoadingModels(false);
        });
    }
    return () => {
      mounted = false;
    };
  }, []);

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
      aria-label={t('brainModel?.dialogAria')}
    >
      {/* Reinvention Integration hub - first (before options) */}
      <div className="brain-model-menu__toggles">
        <div className="brain-model-menu__toggle-row">
          <span className="brain-model-menu__toggle-label">{t('brainModel?.reinventionHub')}</span>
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
                onChange('auto');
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
        {MODEL_OPTIONS.map((option) => {
          const isSelected = !intelligentDigitalBrain && value === option.value;
          const isAvailable = agentList?.length > 0
            ? agentList.includes(option.id)
            : availableModelIds.includes(option.id);
          const isOptionDisabled = intelligentDigitalBrain || (option.comingSoon && !isAvailable);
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
                {t(option.labelKey)}
                {option.id === 'auto' && agentList?.length === 0 && isLoadingModels && (
                  <svg
                    className="brain-model-menu__spinner"
                    width="30"
                    height="30"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    aria-hidden
                  >
                    <circle cx="12" cy="12" r="10" strokeOpacity="0.25" />
                    <path d="M12 2a10 10 0 0 1 10 10" />
                  </svg>
                )}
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
            {t('brainModel?.customOrchestration')}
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
                onChange('auto');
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
