import type { FC } from 'react';
import React, { useCallback, useEffect, useRef, useState } from 'react';

import { useCreateProjectCreate } from '../../api/session-api';
import { useProjects } from '../../contexts/ProjectsContext';
import arrowNarrowRightIcon from '../../icons/arrow-narrow-right.svg';
import saveIcon from '../../icons/save-02.svg';
import closeIcon from '../../icons/x.svg';
import type { TeamMember } from '../TeamMembersManager';

import ProjectActivityLog from './ProjectActivityLog';
import type { ProjectContextData } from './ProjectContext';
import ProjectContext from './ProjectContext';
import ProjectGeneral, {
  validateProjectGeneral,
  type ProjectGeneralErrors,
} from './ProjectGeneral';
import type { ProjectPropertiesData } from './ProjectProperties';
import ProjectProperties from './ProjectProperties';
import ProjectTeamMembers from './ProjectTeamMembers';

type TabId = 'general' | 'context' | 'team-members' | 'properties' | 'activity-log';

interface TabDef {
  id: TabId;
  label: string;
}

const TABS: TabDef[] = [
  { id: 'general', label: 'General' },
  { id: 'context', label: 'Context' },
  { id: 'team-members', label: 'Team members' },
  { id: 'properties', label: 'Properties' },
  { id: 'activity-log', label: 'Activity log' },
];

interface ProjectConfigurationTabsProps {
  className?: string;
  onSave?: () => void;
  onClose?: () => void;
  chatSessionId?: string;
}

function toIsoDateTimeOrNull(ddmmyyyy: string): string | null {
  const raw = ddmmyyyy.trim();
  if (!raw) return null;
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(raw);
  if (!match) return null;
  const [, dd, mm, yyyy] = match;
  const d = Number(dd);
  const m = Number(mm);
  const y = Number(yyyy);
  if (!Number.isFinite(d) || !Number.isFinite(m) || !Number.isFinite(y)) return null;
  const date = new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0));
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

const ProjectConfigurationTabs: FC<ProjectConfigurationTabsProps> = ({
  className = '',
  onSave,
  onClose,
  chatSessionId,
}) => {
  const [activeTab, setActiveTab] = useState<TabId>('general');
  const DEFAULT_HEIGHT_PX = 340;
  const MIN_HEIGHT_PX = 70;
  const MAX_HEIGHT_PX = 380;

  const [heightPx, setHeightPx] = useState(DEFAULT_HEIGHT_PX);
  const dragStartRef = useRef<{ y: number; height: number } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const createProjectCreate = useCreateProjectCreate();

  // --- Centralized form state ---
  const [projectName, setProjectName] = useState('');
  const [description, setDescription] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [contextData, setContextData] = useState<ProjectContextData>({
    servicesInScope: 'Service 1, Service 2, Service 3, +2',
    client: 'Blue Wave',
    industry: 'Industry1, Industry 2, Industry 3, +5',
  });
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [propertiesData, setPropertiesData] = useState<ProjectPropertiesData>({
    models: 'Model 1, Model 2, +3',
    agentSelectionPolicy: 'Policy 1',
  });
  const [generalErrors, setGeneralErrors] = useState<ProjectGeneralErrors>({});
  const { addProject, projects } = useProjects();

  const validate = (): boolean => {
    const existingProjectNames = projects.map((p) => p.project_name);
    const errors = validateProjectGeneral(
      { projectName, description, startDate, endDate },
      existingProjectNames
    );
    setGeneralErrors(errors);
    if (Object.keys(errors).length > 0) {
      setActiveTab('general');
      return false;
    }
    return true;
  };

  const handleSaveClick = () => {
    if (!validate()) return;
    const formData = {
      projectName: projectName.trim(),
      description: description.trim(),
      startDate: startDate || null,
      endDate: endDate || null,
      servicesInScope: contextData.servicesInScope,
      client: contextData.client,
      industry: contextData.industry,
      teamMembers: teamMembers.map((member) => member.id),
      models: propertiesData.models,
      agentSelectionPolicy: propertiesData.agentSelectionPolicy,
    };

    // Call create API then immediately add to sidebar with real project_id
    createProjectCreate({
      project_name: formData.projectName,
      services_in_scope: formData.servicesInScope,
      client: formData.client,
      industry: formData.industry,
      team_members: formData.teamMembers,
      models: formData.models,
      agent_selection_policy: formData.agentSelectionPolicy,
      description: formData.description,
      attachments: [],
      project_start_date: formData.startDate ? toIsoDateTimeOrNull(formData.startDate) : null,
      project_end_date: formData.endDate ? toIsoDateTimeOrNull(formData.endDate) : null,
    })
      .then((res) => {
        addProject(formData.projectName, res.project_id);
      })
      .catch((err) => {
        console.error('[ProjectConfigurationTabs] Failed to create project', err);
        // Optimistic fallback – add locally even if the backend call failed
        addProject(formData.projectName);
      });

    console.info(JSON.stringify(formData, null, 2));
    onSave?.();
    // Notify app to send this message to chat (render in UI + stream API)
    window.dispatchEvent(
      new CustomEvent('project-saved-send-to-chat', {
        detail: { message: 'The project has been successfully saved.', chatSessionId },
      })
    );
  };

  const handleCloseClick = () => {
    onClose?.();
    // Notify app to send this message to chat (render in UI + stream API)
    window.dispatchEvent(
      new CustomEvent('project-saved-send-to-chat', {
        detail: {
          message: 'The user has decided not to save this chat session as a project.',
          chatSessionId,
        },
      })
    );
  };

  // Custom scroll indicator (same as StepsList)
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [scrollIndicatorTop, setScrollIndicatorTop] = useState(0);
  const INDICATOR_HEIGHT = 77;

  const calculateScrollIndicator = useCallback(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    const { scrollTop, scrollHeight, clientHeight } = container;
    const scrollableHeight = scrollHeight - clientHeight;

    if (scrollableHeight <= 0) {
      setScrollIndicatorTop(0);
      return;
    }

    const scrollPercentage = scrollTop / scrollableHeight;
    const availableHeight = clientHeight - INDICATOR_HEIGHT;
    const top = scrollPercentage * availableHeight;

    setScrollIndicatorTop(Math.max(0, Math.min(top, availableHeight)));
  }, []);

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    const handleScroll = () => {
      requestAnimationFrame(calculateScrollIndicator);
    };

    container.addEventListener('scroll', handleScroll, { passive: true });
    calculateScrollIndicator();

    const resizeObserver = new ResizeObserver(calculateScrollIndicator);
    resizeObserver.observe(container);

    return () => {
      container.removeEventListener('scroll', handleScroll);
      resizeObserver.disconnect();
    };
  }, [calculateScrollIndicator, activeTab]);

  const handleDragStart = useCallback(
    (e: React.PointerEvent) => {
      e.preventDefault();
      dragStartRef.current = { y: e.clientY, height: heightPx };
    },
    [heightPx]
  );

  const handlePointerMove = useCallback((e: PointerEvent) => {
    const start = dragStartRef.current;
    if (start === null) return;

    const deltaY = start.y - e.clientY;
    const next = Math.min(MAX_HEIGHT_PX, Math.max(MIN_HEIGHT_PX, start.height + deltaY));
    setHeightPx(next);
  }, []);

  const handlePointerUp = useCallback(() => {
    dragStartRef.current = null;
  }, []);

  const KEYBOARD_STEP_PX = 10;
  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHeightPx((h) => Math.min(MAX_HEIGHT_PX, h + KEYBOARD_STEP_PX));
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHeightPx((h) => Math.max(MIN_HEIGHT_PX, h - KEYBOARD_STEP_PX));
    }
  }, []);

  useEffect(() => {
    document.addEventListener('pointermove', handlePointerMove);
    document.addEventListener('pointerup', handlePointerUp);
    document.addEventListener('pointercancel', handlePointerUp);
    return () => {
      document.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('pointerup', handlePointerUp);
      document.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [handlePointerMove, handlePointerUp]);

  return (
    <div
      ref={containerRef}
      className={`bg-[var(--color-bg-white)] border border-[var(--color-border-default)] flex flex-col relative ${className}`}
      style={{
        height: `${heightPx}px`,
      }}
    >
      {/* Drag Handle */}
      <div
        className="border-t-1 border-t-[var(--color-primary)] cursor-n-resize hover:border-t-opacity-80 transition-all shrink-0"
        style={{ height: '1px' }}
        onPointerDown={handleDragStart}
        onKeyDown={handleKeyDown}
        role="separator"
        aria-label="Resize project configuration panel"
        tabIndex={0}
      />

      {/* Header Section */}
      <div className="flex justify-between items-center px-4 py-3 border-b border-[var(--color-border-default)] bg-bg-default shrink-0 border-t-2 border-t-[var(--color-primary)] rounded-t-md">
        <div className="flex items-center gap-2 text-[color:var(--color-text-primary)] text-base font-medium font-['Graphik'] leading-4">
          <img src={saveIcon} alt="" aria-hidden className="w-5 h-5" />
          <span>Save as Project</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleSaveClick}
            className="w-14 h-8 rounded flex items-center justify-center cursor-pointer transition-colors bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)]"
          >
            <div className="justify-start text-[color:var(--color-white)] text-xs font-medium font-['Graphik']">
              Save
            </div>
          </button>
          <button
            type="button"
            onClick={handleCloseClick}
            aria-label="Close"
            className="w-7 h-7 flex items-center justify-center rounded border border-[var(--color-border-default)] bg-[var(--color-bg-white)] hover:bg-[var(--color-bg-muted)] transition-colors"
          >
            <img src={closeIcon} alt="" aria-hidden className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Body Section */}
      <div className="flex flex-1 overflow-hidden min-h-0">
        {/* Left Side - Vertical Tabs (Same as StepTabs) */}
        <div className="flex flex-col relative flex-shrink-0 w-48 border-r border-[var(--color-border-default)] h-full overflow-hidden">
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
                    : 'text-[color:var(--color-text-secondary)] font-normal'
                }`}
                aria-pressed={isActive}
                aria-label={`${tab.label} tab`}
              >
                {isActive ? (
                  <div className="justify-start text-[color:var(--color-text-primary)] text-sm font-medium font-['Graphik'] leading-6">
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
        <div className="flex-1 relative overflow-hidden">
          <div
            ref={scrollContainerRef}
            className="h-full overflow-y-auto pt-3 pb-6 px-6 [&::-webkit-scrollbar]:hidden [scrollbar-width:none] [-ms-overflow-style:none]"
          >
            {activeTab === 'general' && (
              <ProjectGeneral
                projectName={projectName}
                description={description}
                startDate={startDate}
                endDate={endDate}
                errors={generalErrors}
                onProjectNameChange={(v) => {
                  setProjectName(v);
                  setGeneralErrors((e) => ({ ...e, projectName: undefined }));
                }}
                onDescriptionChange={(v) => {
                  setDescription(v);
                  setGeneralErrors((e) => ({ ...e, description: undefined }));
                }}
                onStartDateChange={(v) => {
                  setStartDate(v);
                  setGeneralErrors((e) => ({ ...e, startDate: undefined }));
                }}
                onEndDateChange={(v) => {
                  setEndDate(v);
                  setGeneralErrors((e) => ({ ...e, endDate: undefined }));
                }}
              />
            )}
            {activeTab === 'context' && (
              <ProjectContext
                data={contextData}
                onChange={(partial) => setContextData((prev) => ({ ...prev, ...partial }))}
              />
            )}
            {activeTab === 'team-members' && (
              <ProjectTeamMembers teamMembers={teamMembers} onTeamMembersChange={setTeamMembers} />
            )}
            {activeTab === 'properties' && (
              <ProjectProperties
                data={propertiesData}
                onChange={(partial) => setPropertiesData((prev) => ({ ...prev, ...partial }))}
              />
            )}
            {activeTab === 'activity-log' && <ProjectActivityLog />}
          </div>
          <div
            className="absolute right-0 w-[2px] bg-[var(--color-border-default)] pointer-events-none"
            style={{
              top: `${scrollIndicatorTop}px`,
              height: INDICATOR_HEIGHT,
              transition: 'top 100ms',
            }}
          />
        </div>
      </div>
    </div>
  );
};

export default ProjectConfigurationTabs;
