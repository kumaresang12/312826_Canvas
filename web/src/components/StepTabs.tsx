import type { FC } from 'react';

import arrowNarrowRightIcon from '../icons/arrow-narrow-right.svg';

export type StepTabId = 'overview' | 'agent' | 'users' | 'history';

interface StepTabsProps {
  activeTab: StepTabId;
  onTabChange: (tab: StepTabId) => void;
  onClose?: () => void;
  orientation?: 'horizontal' | 'vertical';
}

const StepTabs: FC<StepTabsProps> = ({
  activeTab,
  onTabChange,
  onClose: _onClose,
  orientation = 'horizontal',
}) => {
  const tabs: { id: StepTabId; label: string }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'agent', label: 'Agent' },
    { id: 'users', label: 'Users' },
    { id: 'history', label: 'Execution History' },
  ];

  if (orientation === 'vertical') {
    return (
      <div className="flex flex-col gap-1">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => onTabChange(tab.id)}
            className={`relative flex items-center justify-between w-[220px] px-3 py-3 bg-transparent border-0 text-sm text-left transition-colors duration-200 hover:bg-[var(--color-bg-muted)] focus:outline-none focus-visible:bg-[var(--color-bg-muted)] active:bg-[var(--color-bg-muted)] ${
              activeTab === tab.id
                ? '!bg-[var(--color-bg-muted)] !text-black font-semibold z-10'
                : 'text-[var(--color-text-secondary)] font-medium'
            }`}
            aria-pressed={activeTab === tab.id}
          >
            <span className="truncate">{tab.label}</span>
            {activeTab === tab.id && (
              <img
                src={arrowNarrowRightIcon}
                alt=""
                width="16"
                height="16"
                aria-hidden="true"
                className="shrink-0"
              />
            )}
          </button>
        ))}
      </div>
    );
  }

  return (
    <div className="flex items-center justify-between border-b border-zinc-200/40 gap-6">
      <div className="flex gap-6">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => onTabChange(tab.id)}
            aria-pressed={activeTab === tab.id}
            className={`relative py-3 px-0 bg-transparent border-0 border-b-2 cursor-pointer text-sm outline-none -mb-px whitespace-nowrap transition-colors duration-200 ${
              activeTab === tab.id
                ? '!bg-[var(--color-bg-muted)] !border-b-sky-500 !text-black font-semibold z-10'
                : 'border-b-transparent text-[var(--color-text-secondary)] font-medium'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>
    </div>
  );
};

export default StepTabs;
