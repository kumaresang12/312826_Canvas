import type { ComponentType, FC } from 'react';
import React, { useCallback, useEffect, useRef, useState } from 'react';

import { useStrategyFlowStore } from '../../contexts/JourneyFlowStoreContext';
import { useRightPanel } from '../../contexts/RightPanelContext';
import arrowNarrowRightIcon from '../../icons/arrow-narrow-right.svg';
import saveIcon from '../../icons/save-02.svg';
import closeIcon from '../../icons/x.svg';

import ProjectActivityLog from './ProjectActivityLog';
import ProjectContext from './ProjectContext';
import ProjectGeneral from './ProjectGeneral';
import ProjectProperties from './ProjectProperties';
import ProjectTeamMembers from './ProjectTeamMembers';

type TabId = 'general' | 'context' | 'team-members' | 'properties' | 'activity-log';

interface Tab {
  id: TabId;
  label: string;
  component: ComponentType;
}

const TABS: Tab[] = [
  { id: 'general', label: 'General', component: ProjectGeneral },
  { id: 'context', label: 'Context', component: ProjectContext },
  { id: 'team-members', label: 'Team members', component: ProjectTeamMembers },
  { id: 'properties', label: 'Properties', component: ProjectProperties },
  { id: 'activity-log', label: 'Activity log', component: ProjectActivityLog },
];

interface ProjectConfigurationTabsProps {
  className?: string;
  onSave?: () => void;
  onClose?: () => void;
}

const ProjectConfigurationTabs: FC<ProjectConfigurationTabsProps> = ({
  className = '',
  onSave,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<TabId>('general');
  const DEFAULT_HEIGHT_PX = 240;
  const MIN_HEIGHT_PX = 70;
  const MAX_HEIGHT_PX = 380;

  const [heightPx, setHeightPx] = useState(DEFAULT_HEIGHT_PX);
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef<{ y: number; height: number; pointerId: number } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const ActiveComponent = TABS.find((tab) => tab.id === activeTab)?.component ?? ProjectGeneral;
  const { activeStepId } = useRightPanel();
  const { document: storeDocument } = useStrategyFlowStore();
  const activeStepUsers = storeDocument?.steps.find((s) => s.id === activeStepId)?.users ?? [];

  const handleDragStart = useCallback(
    (e: React.PointerEvent) => {
      if (!containerRef.current) return;
      dragStartRef.current = {
        y: e.clientY,
        height: heightPx,
        pointerId: e.pointerId,
      };
      setIsDragging(true);
      containerRef.current.setPointerCapture(e.pointerId);
    },
    [heightPx]
  );

  const handleDragMove = useCallback(
    (e: PointerEvent) => {
      if (!dragStartRef.current || !isDragging) return;
      const deltaY = e.clientY - dragStartRef.current.y;
      const nextHeight = dragStartRef.current.height - deltaY;
      const clampedHeight = Math.max(MIN_HEIGHT_PX, Math.min(MAX_HEIGHT_PX, nextHeight));
      setHeightPx(clampedHeight);
    },
    [isDragging]
  );

  const handleDragEnd = useCallback(() => {
    const pointerId = dragStartRef.current?.pointerId;
    dragStartRef.current = null;
    setIsDragging(false);
    if (containerRef.current && pointerId !== undefined) {
      containerRef.current.releasePointerCapture(pointerId);
    }
  }, []);

  useEffect(() => {
    if (!isDragging) return;
    document.addEventListener('pointermove', handleDragMove);
    document.addEventListener('pointerup', handleDragEnd);
    document.addEventListener('pointercancel', handleDragEnd);
    return () => {
      document.removeEventListener('pointermove', handleDragMove);
      document.removeEventListener('pointerup', handleDragEnd);
      document.removeEventListener('pointercancel', handleDragEnd);
    };
  }, [isDragging, handleDragMove, handleDragEnd]);

  return (
    <div
      ref={containerRef}
      className={`bg-white border border-zinc-200 flex flex-col relative ${className}`}
      style={{
        height: `${heightPx}px`,
      }}
    >
      {/* Drag Handle */}
      <div
        role="separator"
        aria-label="Drag to move project configuration"
        tabIndex={0}
        onPointerDown={handleDragStart}
        className="absolute left-0 right-0 top-0 h-3 cursor-ns-resize flex items-center justify-center z-20 touch-none before:content-[''] before:absolute before:left-1/2 before:top-1/2 before:-translate-x-1/2 before:-translate-y-1/2 before:w-12 before:h-1 before:rounded-full before:bg-[var(--color-border-default)] transition-colors"
      />

      {/* Header Section */}
      <div className="flex justify-between items-center px-4 py-3 border-b border-zinc-200 flex-shrink-0">
        <div className="flex items-center gap-2 text-indigo-950 text-base font-medium font-['Graphik'] leading-4">
          <img src={saveIcon} alt="" aria-hidden className="w-5 h-5" />
          <span>Save as Project</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onSave}
            className="w-14 h-8 rounded flex items-center justify-center cursor-pointer transition-colors bg-[#46AFB8] hover:brightness-95"
          >
            <div className="justify-start text-white text-xs font-medium font-['Graphik']">
              Save
            </div>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-7 h-7 flex items-center justify-center rounded border border-zinc-200 bg-white hover:bg-[var(--color-bg-muted)] transition-colors"
          >
            <img src={closeIcon} alt="" aria-hidden className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Body Section */}
      <div className="flex flex-1 overflow-hidden min-h-0">
        {/* Left Side - Vertical Tabs (Same as StepTabs) */}
        <div className="flex flex-col relative flex-shrink-0 w-48 border-r border-zinc-200 h-full overflow-hidden">
          {TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`w-48 h-14 flex-shrink-0 relative flex items-center justify-between pl-4 pr-3 bg-transparent border-0 text-sm text-left transition-colors duration-200 hover:bg-[var(--color-bg-muted)] focus:outline-none focus-visible:bg-[var(--color-bg-muted)] active:bg-[var(--color-bg-muted)] ${
                  isActive
                    ? '!bg-[var(--color-bg-muted)] z-10'
                    : 'text-[var(--color-text-secondary)] font-normal'
                }`}
                aria-pressed={isActive}
                aria-label={`${tab.label} tab`}
              >
                {isActive ? (
                  <div className="justify-start text-indigo-950 text-sm font-medium font-['Graphik'] leading-6">
                    {tab.label}
                  </div>
                ) : (
                  <span className="truncate">{tab.label}</span>
                )}
                {isActive && (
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

        {/* Right Side - Dynamic Content Area */}
        <div
          className={`flex-1 pt-3 pb-6 px-6 overflow-y-auto ${
            isDragging
              ? '[&::-webkit-scrollbar]:hidden [scrollbar-width:none] [-ms-overflow-style:none]'
              : ''
          }`}
        >
          {activeTab === 'team-members' ? (
            <ProjectTeamMembers users={activeStepUsers} />
          ) : (
            activeTab && <ActiveComponent />
          )}
        </div>
      </div>
    </div>
  );
};

export default ProjectConfigurationTabs;
