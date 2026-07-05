/**
 * Control Plane — Project Management (list view)
 * Same UIUX as ProjectsPage. Uses mock data; replace with real API later.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import type { ListProjectItemWithMetadata } from '../../../api/session-api';
import AppTooltip from '../../AppTooltip';
import { MOCK_CP_PROJECTS } from '../../../mocks/controlPlane/mockCpProjects';
import CpCreateProjectModal from './CpCreateProjectModal';

import CalendarIcon    from '../../../icons/calendar.svg';
import DotsVerticalIcon from '../../../icons/dots-vertical.svg';
import EyeIcon         from '../../../icons/eye.svg';
import FolderOpenIcon  from '../../../icons/folder-green.svg';
import FolderIcon      from '../../../icons/folder.svg';
import ArrowRightIcon  from '../../../icons/right-arrow.svg';
import SearchSvg       from '../../../icons/search.svg';
import noActivityLogIcon from '../../../icons/No_activity_log.svg';

interface TeamMember {
  id: string;
  initials: string;
  name: string;
}

interface Project {
  id: string;
  title: string;
  description: string;
  associatedEntity: string;
  date: string;
  status: string;
  teamMembers: TeamMember[];
}

function formatDate(dateString: string | null | undefined): string {
  if (!dateString) return '';
  try {
    const date = new Date(dateString);
    const month = date.toLocaleDateString('en-US', { month: 'short' });
    const year = date.getFullYear();
    return `${month} ${year}`;
  } catch {
    return '';
  }
}

function mapApiProject(apiProject: ListProjectItemWithMetadata): Project {
  const teamMembers: TeamMember[] =
    apiProject.team_members?.map((member) => ({
      id: member.id,
      initials: (member.first_name || '').charAt(0).toUpperCase() || '',
      name: `${member.first_name || ''} ${member.last_name || ''}`.trim() || 'Unknown',
    })) ?? [];

  return {
    id: apiProject.project_id,
    title: apiProject.project_name || '',
    description: apiProject.description || '',
    associatedEntity: apiProject.client || '',
    date: formatDate(apiProject.project_end_date),
    status: apiProject.status || 'Draft',
    teamMembers,
  };
}

const STATUS_STYLES: Record<string, string> = {
  Active:   'bg-emerald-50 text-emerald-700 border-emerald-200',
  Draft:    'bg-yellow-50 text-yellow-700 border-yellow-200',
  Archived: 'bg-bg-muted text-text-secondary border-border-default',
};

const AVATAR_COLORS = [
  'bg-emerald-300/20',
  'bg-blue-100',
  'bg-yellow-100',
  'bg-pink-300/20',
  'bg-purple-300/20',
];

interface Props {
  onSelectProject: (projectId: string) => void;
}

export default function CpProjectsPage({ onSelectProject }: Props) {
  const [searchQuery, setSearchQuery] = useState('');
  const [projects, setProjects] = useState<Project[]>([]);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);
  const dropdownRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // Load mock data — same pattern as real API call
  useEffect(() => {
    setProjects(MOCK_CP_PROJECTS.map(mapApiProject));
  }, []);

  // Close dropdowns on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (!openDropdownId) return;
      const el = dropdownRefs.current[openDropdownId];
      if (el && !el.contains(event.target as Node)) setOpenDropdownId(null);
    };
    if (openDropdownId) document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [openDropdownId]);

  const handleProjectCreated = useCallback((newProject: ListProjectItemWithMetadata) => {
    setProjects((prev) => [mapApiProject(newProject), ...prev]);
    setShowCreateModal(false);
  }, []);

  const filteredProjects = (() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.associatedEntity.toLowerCase().includes(q),
    );
  })();

  const getAvatarColor = (index: number) => AVATAR_COLORS[index % AVATAR_COLORS.length];

  return (
    <>
      <div className="flex flex-col h-full overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-8 pt-5 pb-0">
          <header>
            <h1 className="text-[28px] font-normal text-text-primary">Projects</h1>
            <p className="text-sm leading-5 text-text-secondary">
              Manage and track all transformation initiatives across towers
            </p>
          </header>
          <button
            className="px-5 py-2.5 rounded-xl inline-flex justify-start items-center gap-2 transition-opacity hover:opacity-90"
            style={{ background: 'var(--gradient-reinvent)' }}
            onClick={() => setShowCreateModal(true)}
          >
            <img src={FolderIcon} className="w-4 h-4" alt="folder" />
            <span className="text-center text-white text-sm font-medium leading-5">Create Project</span>
          </button>
        </div>

        {/* Search */}
        <div className="flex items-center px-8 py-5">
          <div className="relative flex-1">
            <img src={SearchSvg} className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4" alt="search" />
            <input
              type="text"
              placeholder="Search projects or clients..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-lg border border-border-default bg-bg-default py-2.5 pl-11 pr-4 text-[15px] text-text-primary placeholder-text-secondary focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>
        </div>


        {/* Cards grid */}
        <div className="flex-1 overflow-auto px-8 py-6">
          {filteredProjects.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <img src={noActivityLogIcon} alt="No projects" width={80} height={80} className="mb-6 mx-auto" />
              {searchQuery.trim().length > 0 ? (
                <>
                  <p className="text-[15px] font-semibold text-text-primary">No results found!</p>
                  <p className="mt-1 text-sm text-text-secondary">
                    We couldn&apos;t find any results for &apos;{searchQuery.trim()}&apos;
                  </p>
                </>
              ) : (
                <>
                  <p className="text-[15px] font-semibold text-text-primary">No projects yet</p>
                  <p className="mt-1 text-sm text-text-secondary">Create a new project to get started</p>
                </>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredProjects.map((project) => (
                <div
                  key={project.id}
                  className="group relative flex w-full cursor-pointer flex-col rounded-lg border border-border-default bg-bg-default p-6 shadow-sm transition-all hover:border-transparent hover:shadow-card hover:[background:linear-gradient(var(--color-bg-default),var(--color-bg-default))_padding-box,linear-gradient(90deg,#46AFB8,#E5B659)_border-box]"
                  onClick={() => onSelectProject(project.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => { if (e.key === 'Enter') onSelectProject(project.id); }}
                >
                  {/* Action icons — top right */}
                  <div className="absolute right-4 top-6 flex items-center gap-0 opacity-100">
                    <button
                      type="button"
                      className="flex size-8 items-center justify-center rounded text-text-secondary hover:bg-bg-muted hover:text-text-primary transition-colors"
                      aria-label="View project"
                      onClick={(e) => { e.stopPropagation(); onSelectProject(project.id); }}
                    >
                      <img src={EyeIcon} className="w-4 h-4" alt="View project" />
                    </button>
                    <div
                      className="relative"
                      ref={(el) => (dropdownRefs.current[project.id] = el)}
                    >
                      <button
                        type="button"
                        className="flex size-8 items-center justify-center rounded text-text-secondary hover:bg-bg-muted hover:text-text-primary transition-colors"
                        aria-label="More options"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenDropdownId(openDropdownId === project.id ? null : project.id);
                        }}
                      >
                        <img src={DotsVerticalIcon} className="w-4 h-4" alt="More options" />
                      </button>
                      {openDropdownId === project.id && (
                        <div
                          className="absolute right-0 top-9 w-28 rounded bg-bg-white shadow-[0px_4px_10px_0px_rgba(0,0,0,0.09)] outline outline-1 outline-offset-[-1px] outline-border-default"
                          style={{ zIndex: 'var(--z-dropdown)' }}
                        >
                          <div className="flex flex-col gap-0.5 p-1.5">
                            <button
                              type="button"
                              className="h-7 w-full rounded px-2 py-1.5 text-left text-xs font-normal leading-4 text-text-primary transition-colors hover:bg-bg-muted"
                              onClick={(e) => {
                                e.stopPropagation();
                                setOpenDropdownId(null);
                                onSelectProject(project.id);
                              }}
                            >
                              Edit
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Folder icon */}
                  <div className="mb-4 flex items-start">
                    <div className="flex size-11 items-center justify-center rounded-lg bg-bg-muted">
                      <img src={FolderOpenIcon} className="w-5 h-5" alt="folder" />
                    </div>
                  </div>

                  {/* Title + status */}
                  <div className="mb-2 flex items-start gap-2">
                    <h3 className="flex-1 text-[16px] font-medium leading-tight tracking-[-0.16px] text-text-primary">
                      {project.title}
                    </h3>
                    <span
                      className={`mt-0.5 shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium ${STATUS_STYLES[project.status] ?? STATUS_STYLES['Draft']}`}
                    >
                      {project.status}
                    </span>
                  </div>

                  {/* Description */}
                  <p className="mb-4 line-clamp-2 text-[14px] leading-relaxed text-text-secondary">
                    {project.description}
                  </p>

                  {/* Client & date */}
                  {(project.associatedEntity.trim().length > 0 || project.date.trim().length > 0) && (
                    <div className="mb-4 flex items-center gap-1.5 text-[14px] text-text-secondary">
                      {project.associatedEntity.trim().length > 0 && (
                        <span>{project.associatedEntity}</span>
                      )}
                      {project.associatedEntity.trim().length > 0 && project.date.trim().length > 0 && (
                        <span className="mx-1">•</span>
                      )}
                      {project.date.trim().length > 0 && (
                        <>
                          <img src={CalendarIcon} className="w-3.5 h-3.5" alt="calendar" />
                          <span>{project.date}</span>
                        </>
                      )}
                    </div>
                  )}

                  {/* Team members & arrow */}
                  <div className="mt-auto flex items-center justify-between">
                    <div className="flex items-center -space-x-2">
                      {project.teamMembers.slice(0, 2).map((member, index) => (
                        <AppTooltip key={member.id} content={member.name}>
                          <div
                            className={`w-7 h-7 ${getAvatarColor(index)} rounded-full outline outline-1 outline-offset-[-1px] outline-white inline-flex justify-center items-center`}
                          >
                            <span className="text-center text-slate-800 text-xs font-medium leading-4">
                              {member.initials}
                            </span>
                          </div>
                        </AppTooltip>
                      ))}
                      {project.teamMembers.length > 2 && (
                        <div className="w-7 h-7 bg-yellow-100 rounded-full outline outline-1 outline-offset-[-1px] outline-white inline-flex justify-center items-center">
                          <span className="text-center text-slate-800 text-xs font-medium leading-4">
                            +{project.teamMembers.length - 2}
                          </span>
                        </div>
                      )}
                    </div>
                    <img
                      src={ArrowRightIcon}
                      className="w-5 h-5 opacity-0 group-hover:opacity-100 transition-opacity"
                      alt="Open project"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {showCreateModal && (
        <CpCreateProjectModal
          onClose={() => setShowCreateModal(false)}
          onCreated={handleProjectCreated}
        />
      )}
    </>
  );
}
