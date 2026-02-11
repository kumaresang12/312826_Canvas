import type { FC } from 'react';
import { MdClose } from 'react-icons/md';

export type StepTabId = 'overview' | 'agent' | 'users' | 'history';

interface StepTabsProps {
  activeTab: StepTabId;
  onTabChange: (tab: StepTabId) => void;
  onClose?: () => void;
}

const StepTabs: FC<StepTabsProps> = ({ activeTab, onTabChange, onClose }) => {
  const tabs: { id: StepTabId; label: string }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'agent', label: 'Agent' },
    { id: 'users', label: 'Users' },
    { id: 'history', label: 'Execution History' },
  ];

  return (
    <div className="flex items-center justify-between border-b border-zinc-200/40 gap-6">
      <div className="flex gap-6">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => onTabChange(tab.id)}
            className={`py-3 px-0 bg-transparent border-0 border-b-2 cursor-pointer text-sm outline-none -mb-px whitespace-nowrap transition-colors duration-200 ${
              activeTab === tab.id
                ? 'border-b-sky-500 text-black font-semibold'
                : 'border-b-transparent text-[var(--color-text-secondary)] font-medium'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          className="flex items-center justify-center w-6 h-6 rounded hover:bg-bg-hover-light transition-colors text-text-secondary hover:text-text-primary -mb-px"
          aria-label="Close"
        >
          <MdClose className="w-5 h-5" />
        </button>
      )}
    </div>
  );
};

export default StepTabs;
