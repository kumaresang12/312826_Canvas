import type { FC } from 'react';

import arrowNarrowRightIcon from '../icons/arrow-narrow-right.svg';

export type StepTabId = 'overview' | 'agent' | 'users' | 'history'| 'assign-members' ;

interface StepTabsProps {
  activeTab: StepTabId;
  onTabChange: (tab: StepTabId) => void;
  onClose?: () => void;
  orientation?: 'horizontal' | 'vertical';
  disableUserTab?: boolean;
}

const StepTabs: FC<StepTabsProps> = ({
  activeTab,
  onTabChange,
  onClose: _onClose,
  orientation = 'horizontal',
  disableUserTab = true,
}) => {
  const tabs: { id: StepTabId; label: string }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'agent', label: 'Agent' },
    // { id: 'users', label: 'Users' },
    { id: 'assign-members', label: 'Team Members' },
    { id: 'history', label: 'History' },
  ];

  const isTabDisabled = (tabId: StepTabId) => tabId === 'users' && disableUserTab;

  if (orientation === 'vertical') {
    return (
      <div className="flex flex-col relative">
        {activeTab && (
          <div className="absolute w-96 h-[var(--layout-step-tabs-height)] origin-top-left rotate-180 bg-[var(--color-bg-white)] border border-[var(--color-border-default)] pointer-events-none -z-10" />
        )}
        {tabs.map((tab) => {
          const disabled = isTabDisabled(tab.id);
          return (
            <button
              key={tab.id}
              type="button"
              title={
                disabled
                  ? 'You cannot assign this step to a user until the chat is saved under a project.'
                  : undefined
              }
              aria-disabled={disabled}
              onClick={() => !disabled && onTabChange(tab.id)}
              className={`relative flex items-center justify-between w-[220px] pl-4 pr-3 py-3 bg-transparent border-0 text-sm text-left transition-colors duration-200 focus:outline-none ${
                disabled
                  ? 'cursor-not-allowed opacity-60 text-[var(--color-text-secondary)]'
                  : activeTab === tab.id
                    ? '!bg-[var(--color-bg-muted)] z-10 hover:bg-[var(--color-bg-muted)] focus-visible:bg-[var(--color-bg-muted)] active:bg-[var(--color-bg-muted)]'
                    : 'text-[var(--color-text-secondary)] font-normal hover:bg-[var(--color-bg-muted)] focus-visible:bg-[var(--color-bg-muted)] active:bg-[var(--color-bg-muted)]'
              }`}
              aria-pressed={activeTab === tab.id}
            >
              {activeTab === tab.id ? (
                <div className="justify-start text-[var(--color-text-primary)] text-sm font-medium font-['Inter'] leading-6">
                  {tab.label}
                </div>
              ) : (
                <span className="truncate">{tab.label}</span>
              )}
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
          );
        })}
      </div>
    );
  }

  return (
    <div className="flex items-center justify-between border-b border-[var(--color-border-default)] gap-6">
      <div className="flex gap-6">
        {tabs.map((tab) => {
          const disabled = isTabDisabled(tab.id);
          return (
            <button
              key={tab.id}
              type="button"
              title={
                disabled
                  ? 'You cannot assign this step to a user until the chat is saved under a project.'
                  : undefined
              }
              aria-disabled={disabled}
              onClick={() => !disabled && onTabChange(tab.id)}
              aria-pressed={activeTab === tab.id}
              className={`relative py-3 px-0 bg-transparent border-0 border-b-2 text-sm outline-none -mb-px whitespace-nowrap transition-colors duration-200 ${
                disabled
                  ? 'cursor-not-allowed opacity-60 border-b-transparent text-[var(--color-text-secondary)]'
                  : activeTab === tab.id
                    ? '!bg-[var(--color-bg-muted)] !border-b-[var(--color-primary)] z-10 cursor-pointer'
                    : 'border-b-transparent text-[var(--color-text-secondary)] font-normal cursor-pointer'
              }`}
            >
              {activeTab === tab.id ? (
                <div className="justify-start text-[var(--color-text-primary)] text-sm font-medium font-['Inter'] leading-6">
                  {tab.label}
                </div>
              ) : (
                tab.label
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default StepTabs;
