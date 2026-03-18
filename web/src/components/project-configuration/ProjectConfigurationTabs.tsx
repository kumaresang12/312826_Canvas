import type { FC } from 'react';
import React, { useCallback, useEffect, useRef, useState } from 'react';

import {
  useCreateProjectCreate,
  useGetAgentSelectionPolicies,
  useGetProject,
  useGetProjectClients,
  useGetProjectIndustries,
  useGetProjectModels,
  useUpdateProject,
  type GetProjectResponse,
  type ProjectAgentSelectionPolicyOption,
  type ProjectClientOption,
  type ProjectIndustryOption,
  type ProjectModelOption,
} from '../../api/session-api';
import { useProjects } from '../../contexts/ProjectsContext';
import arrowNarrowRightIcon from '../../icons/arrow-narrow-right.svg';
import saveIcon from '../../icons/save-02.svg';
import closeIcon from '../../icons/x.svg';
import { useCanvasSessionStore } from '../../stores/canvasSessionStore';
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
  /** When set, the panel fetches existing project details and opens in edit mode. */
  existingProjectId?: string;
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

/** Convert an ISO date string (e.g. "2026-03-12T00:00:00") to DD/MM/YYYY for the form. */
function isoDateToDdMmYyyy(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
}

const ProjectConfigurationTabs: FC<ProjectConfigurationTabsProps> = ({
  className = '',
  onSave,
  onClose,
  chatSessionId,
  existingProjectId,
}) => {
  const [activeTab, setActiveTab] = useState<TabId>('general');
  const DEFAULT_HEIGHT_PX = 340;
  const MIN_HEIGHT_PX = 70;
  const MAX_HEIGHT_PX = 380;

  const [heightPx, setHeightPx] = useState(DEFAULT_HEIGHT_PX);
  const dragStartRef = useRef<{ y: number; height: number } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const createProjectCreate = useCreateProjectCreate();
  const getProject = useGetProject();
  const updateProject = useUpdateProject();
  const getProjectClients = useGetProjectClients();
  const getProjectIndustries = useGetProjectIndustries();
  const getProjectModels = useGetProjectModels();
  const getAgentSelectionPolicies = useGetAgentSelectionPolicies();
  const chatId = useCanvasSessionStore((s) => s.chatId);

  // --- Edit mode state ---
  const [isEditMode, setIsEditMode] = useState(false);
  const [loadingProject, setLoadingProject] = useState(false);
  const [editProjectId, setEditProjectId] = useState<string | null>(null);
  const projectFetchedRef = useRef(false);

  // --- Dropdown data from API ---
  const [clientOptions, setClientOptions] = useState<ProjectClientOption[]>([]);
  const [industryOptions, setIndustryOptions] = useState<ProjectIndustryOption[]>([]);
  const [modelOptions, setModelOptions] = useState<ProjectModelOption[]>([]);
  const [agentSelectionPolicyOptions, setAgentSelectionPolicyOptions] = useState<
    ProjectAgentSelectionPolicyOption[]
  >([]);
  const dropdownsFetchedRef = useRef(false);

  useEffect(() => {
    if (dropdownsFetchedRef.current) return;
    dropdownsFetchedRef.current = true;

    getProjectClients()
      .then((clients) => setClientOptions(clients))
      .catch((err) => console.error('[ProjectConfigurationTabs] Failed to fetch clients', err));

    getProjectIndustries()
      .then((industries) => setIndustryOptions(industries))
      .catch((err) => console.error('[ProjectConfigurationTabs] Failed to fetch industries', err));

    getProjectModels()
      .then((models) => setModelOptions(models))
      .catch((err) => console.error('[ProjectConfigurationTabs] Failed to fetch models', err));

    getAgentSelectionPolicies()
      .then((policies) => setAgentSelectionPolicyOptions(policies))
      .catch((err) =>
        console.error('[ProjectConfigurationTabs] Failed to fetch agent selection policies', err)
      );
  }, [getProjectClients, getProjectIndustries, getProjectModels, getAgentSelectionPolicies]);

  // --- Fetch existing project when existingProjectId is provided ---
  useEffect(() => {
    if (!existingProjectId || projectFetchedRef.current) return;
    projectFetchedRef.current = true;
    setLoadingProject(true);

    getProject(existingProjectId)
      .then((project: GetProjectResponse) => {
        setEditProjectId(project.project_id);
        setIsEditMode(true);
        // Pre-populate form fields
        setProjectName(project.project_name ?? '');
        setDescription(project.description ?? '');
        setStartDate(isoDateToDdMmYyyy(project.project_start_date));
        setEndDate(isoDateToDdMmYyyy(project.project_end_date));
        setContextData({
          client: project.client ?? '',
          industry:
            Array.isArray(project.industry) && project.industry.length > 0
              ? project.industry.join(', ')
              : '',
        });
        if (Array.isArray(project.team_members)) {
          setTeamMembers(
            project.team_members.map((m) => ({
              id: m.id,
              name: `${m.first_name} ${m.last_name}`.trim(),
              first_name: m.first_name,
              last_name: m.last_name,
              role: (m.role as TeamMember['role']) ?? undefined,
            }))
          );
        }
        setPropertiesData({
          models:
            Array.isArray(project.models) && project.models.length > 0
              ? project.models.join(', ')
              : '',
          agentSelectionPolicy: project.agent_selection_policy ?? '',
        });
        console.log('[ProjectConfigurationTabs] Loaded existing project:', project.project_id);
      })
      .catch((err) => {
        console.error('[ProjectConfigurationTabs] Failed to fetch project', err);
      })
      .finally(() => setLoadingProject(false));
  }, [existingProjectId, getProject]);

  // --- Fetch existing project when existingProjectId is provided ---
  useEffect(() => {
    if (!existingProjectId || projectFetchedRef.current) return;
    projectFetchedRef.current = true;
    setLoadingProject(true);

    getProject(existingProjectId)
      .then((project: GetProjectResponse) => {
        setEditProjectId(project.project_id);
        setIsEditMode(true);
        // Pre-populate form fields
        setProjectName(project.project_name ?? '');
        setDescription(project.description ?? '');
        setStartDate(isoDateToDdMmYyyy(project.project_start_date));
        setEndDate(isoDateToDdMmYyyy(project.project_end_date));
        setContextData({
          client: project.client ?? '',
          industry:
            Array.isArray(project.industry) && project.industry.length > 0
              ? project.industry.join(', ')
              : '',
        });
        if (Array.isArray(project.team_members)) {
          setTeamMembers(
            project.team_members.map((m) => ({
              id: m.id,
              name: `${m.first_name} ${m.last_name}`.trim(),
              first_name: m.first_name,
              last_name: m.last_name,
              role: (m.role as TeamMember['role']) ?? undefined,
            }))
          );
        }
        setPropertiesData({
          models:
            Array.isArray(project.models) && project.models.length > 0
              ? project.models.join(', ')
              : '',
          agentSelectionPolicy: project.agent_selection_policy ?? '',
        });
        console.log('[ProjectConfigurationTabs] Loaded existing project:', project.project_id);
      })
      .catch((err) => {
        console.error('[ProjectConfigurationTabs] Failed to fetch project', err);
      })
      .finally(() => setLoadingProject(false));
  }, [existingProjectId, getProject]);

  // --- Centralized form state ---
  const [projectName, setProjectName] = useState('');
  const [description, setDescription] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [contextData, setContextData] = useState<ProjectContextData>({
    client: '',
    industry: '',
  });
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [propertiesData, setPropertiesData] = useState<ProjectPropertiesData>({
    models: '',
    agentSelectionPolicy: '',
  });
  const [generalErrors, setGeneralErrors] = useState<ProjectGeneralErrors>({});
  const { addProject, projects, refreshProjects } = useProjects();

  const validate = (): boolean => {
    // In edit mode, skip duplicate-name check for the current project's own name
    const existingProjectNames = isEditMode
      ? projects.filter((p) => p.project_id !== editProjectId).map((p) => p.project_name)
      : projects.map((p) => p.project_name);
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
      client: contextData.client,
      industry: contextData.industry,
      // Pass full team member objects expected by the backend (id, first_name, last_name, role)
      teamMembers: teamMembers.map((member) => ({
        id: member.id,
        first_name: member.first_name,
        last_name: member.last_name,
        role: member.role ?? '',
      })),
      models: propertiesData.models,
      agentSelectionPolicy: propertiesData.agentSelectionPolicy,
    };

    if (isEditMode && editProjectId) {
      // --- Update existing project ---
      const industryArray = formData.industry
        ? formData.industry
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : [];
      const modelsArray = formData.models
        ? formData.models
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : [];

      updateProject(editProjectId, {
        project_name: formData.projectName,
        client: formData.client || null,
        industry: industryArray.length > 0 ? industryArray : null,
        team_members: formData.teamMembers.map((m) => ({
          id: m.id,
          first_name: m.first_name,
          last_name: m.last_name,
          role: m.role,
        })),
        models: modelsArray.length > 0 ? modelsArray : null,
        agent_selection_policy: formData.agentSelectionPolicy || null,
        description: formData.description || null,
        project_start_date: formData.startDate ? toIsoDateTimeOrNull(formData.startDate) : null,
        project_end_date: formData.endDate ? toIsoDateTimeOrNull(formData.endDate) : null,
      })
        .then(() => {
          console.log('[ProjectConfigurationTabs] Project updated:', editProjectId);
          refreshProjects();
        })
        .catch((err) => {
          console.error('[ProjectConfigurationTabs] Failed to update project', err);
        });

      onSave?.();
      window.dispatchEvent(
        new CustomEvent('project-saved-send-to-chat', {
          detail: { message: 'The project has been successfully updated.', chatSessionId },
        })
      );
    } else {
      // --- Create new project ---
      createProjectCreate({
        project_name: formData.projectName,
        chat_session_id: chatId ?? null,
        client: formData.client,
        industry: formData.industry,
        team_members: formData.teamMembers.map((m) => ({
          id: m.id,
          first_name: m.first_name,
          last_name: m.last_name,
          role: m.role,
        })),
        models: formData.models,
        agent_selection_policy: formData.agentSelectionPolicy,
        description: formData.description,
        attachments: [],
        project_start_date: formData.startDate ? toIsoDateTimeOrNull(formData.startDate) : null,
        project_end_date: formData.endDate ? toIsoDateTimeOrNull(formData.endDate) : null,
        files: contextData.attachments ?? [],
      })
        .then((res) => {
          addProject(formData.projectName, res.project_id);
          console.log(
            '[ProjectConfigurationTabs] Project added optimistically:',
            formData.projectName,
            res.project_id
          );
          refreshProjects();
        })
        .catch((err) => {
          console.error('[ProjectConfigurationTabs] Failed to create project', err);
          addProject(formData.projectName);
        });

      onSave?.();
      window.dispatchEvent(
        new CustomEvent('project-saved-send-to-chat', {
          detail: { message: 'The project has been successfully saved.', chatSessionId },
        })
      );
    }

    console.info(JSON.stringify(formData, null, 2));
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
          <span>{isEditMode ? 'Project Details' : 'Save as Project'}</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleSaveClick}
            disabled={loadingProject}
            className={`h-8 rounded flex items-center justify-center cursor-pointer transition-colors bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] ${isEditMode ? 'w-[4.5rem]' : 'w-14'}`}
          >
            <div className="justify-start text-[color:var(--color-white)] text-xs font-medium font-['Graphik']">
              {isEditMode ? 'Update' : 'Save'}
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
                clientOptions={clientOptions}
                industryOptions={industryOptions}
              />
            )}
            {activeTab === 'team-members' && (
              <ProjectTeamMembers teamMembers={teamMembers} onTeamMembersChange={setTeamMembers} />
            )}
            {activeTab === 'properties' && (
              <ProjectProperties
                data={propertiesData}
                onChange={(partial) => setPropertiesData((prev) => ({ ...prev, ...partial }))}
                modelOptions={modelOptions}
                agentSelectionPolicyOptions={agentSelectionPolicyOptions}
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
