import type { FC } from 'react';

export type StepTabId = 'overview' | 'agent' | 'users' | 'history';

interface StepTabsProps {
  activeTab: StepTabId;
  onTabChange: (tab: StepTabId) => void;
}

const StepTabs: FC<StepTabsProps> = ({ activeTab, onTabChange }) => {
  const tabs: { id: StepTabId; label: string }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'agent', label: 'Agent' },
    { id: 'users', label: 'Users' },
    { id: 'history', label: 'Execution History' },
  ];

  return (
    <div className="flex border-b border-zinc-200/40 gap-6">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          onClick={() => onTabChange(tab.id)}
          className={`py-3 px-0 bg-transparent border-0 border-b-2 cursor-pointer text-sm outline-none -mb-px whitespace-nowrap transition-colors duration-200 ${
            activeTab === tab.id
              ? 'border-b-[#46AFB8] text-black font-semibold'
              : 'border-b-transparent text-[var(--color-text-secondary,#64748b)] font-medium'
          }`}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
};

export default StepTabs;
