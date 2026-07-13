import { Toast } from '@reinvention-ai/canvas-core';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router-dom';

import type { ListProjectItemWithMetadata } from '../api/session-api';
import {
  useCreateChatSession,
  useDeleteProject,
  useListFavorites,
  useListProjects,
} from '../api/session-api';
import { useAuth } from '../auth/hooks/useAuth';
import AppTooltip from '../components/AppTooltip';
import TransparentSection from '../components/TransparentSection';
import ProjectDeleteConfirmationDialog from '../components/ProjectDeleteConfirmationDialog';
import { useFavoriteActions } from '../hooks/useFavoriteActions';
import { useProjectDeleteConfirmation } from '../hooks/useProjectDeleteConfirmation';
import { useEntitySyncStore } from '../stores/useEntitySyncStore';
import { syncDeletionSuccess } from '../utils/deletionWorkflow';
import BookmarkCheckIcon from '../icons/bookmark-check.svg';
import BookmarkIcon from '../icons/bookmark.svg';
import CalendarIcon from '../icons/calendar.svg';
import DotsVerticalIcon from '../icons/dots-vertical.svg';
import EyeIcon from '../icons/eye.svg';
import FolderOpenIcon from '../icons/folder-green.svg';
import FolderIcon from '../icons/folder.svg';
import ArrowRightIcon from '../icons/right-arrow.svg';
import SearchSvg from '../icons/search.svg';
import noActivityLogIcon from '../icons/No_activity_log.svg';
import { ROUTE_PATHS } from '../router/paths';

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
  teamMembers: TeamMember[];
  createdByMe?: boolean;
  assignedToMe?: boolean;
  // Derived from the caller's team_member.role on the project. Mirrors the
  // OPA capability `project.metadata.edit` (owner + editor only). Used to
  // gate the card's "Edit" action so Members don't get a 403 from the
  // backend after clicking through. See LOCAL_KEYCLOAK_SETUP.md / Rego
  // policy at 312826_OPA/opa/policies/authz/v1/access/canvas_project.rego.
  canEdit: boolean;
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

function formatTabCount(count: number): string {
  return count === 0 ? '0' : String(count).padStart(2, '0');
}

function mapApiProjectToProject(
  apiProject: ListProjectItemWithMetadata,
  currentUserId: string | null,
): Project {
  const teamMembers: TeamMember[] =
    apiProject.team_members?.map((member) => ({
      id: member.id,
      initials: (member.first_name || '').charAt(0).toUpperCase() || '',
      name: member.first_name || 'Unknown',
    })) || [];

  // Derive can_edit from the caller's role on the project. Match OPA's
  // role_permissions: only `owner` and `editor` carry project.metadata.edit.
  // Falls back to `createdByMe` when team_members is missing (e.g. just-
  // created projects), since the creator is always the owner.
  const myMembership = currentUserId
    ? apiProject.team_members?.find((m) => m.id === currentUserId)
    : undefined;
  const myRole = (myMembership?.role || '').toLowerCase();
  const canEdit =
    Boolean(apiProject.createdByMe) || myRole === 'owner' || myRole === 'editor';

  return {
    id: apiProject.project_id,
    title: apiProject.project_name || '',
    description: apiProject.description || '',
    associatedEntity: apiProject.client || '',
    date: formatDate(apiProject.project_end_date),
    teamMembers,
    createdByMe: apiProject.createdByMe,
    assignedToMe: apiProject.assignedToMe,
    canEdit,
  };
}

export default function ProjectsPage() {
  const { t } = useTranslation('status');
  const { t: tEmpty } = useTranslation('emptyState');
  const { t: tDialog } = useTranslation('dialogs');
  const { t: tPages } = useTranslation('pages');
  const navigate = useNavigate();
  const location = useLocation();
  const [activeFilter, setActiveFilter] = useState<'all' | 'created-by-me' | 'assigned-to-me'>(
    'all'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isCreatingProjectSession, setIsCreatingProjectSession] = useState(false);
  const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);
  const [favoriteToast, setFavoriteToast] = useState<{
    title: string;
    variant: 'success' | 'error' | 'info';
  } | null>(() => {
    const s = location.state as { archiveToast?: { title: string; variant: 'success' | 'error' | 'info' } } | null;
    return s?.archiveToast ?? null;
  });
  const dropdownRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const listProjects = useListProjects();
  const listFavorites = useListFavorites();
  const archiveProject = useDeleteProject();
  const createChatSession = useCreateChatSession();
  const { user: authUser } = useAuth();
  const currentUserId = authUser?.id ?? null;
  const { favoritedProjectIds, hydrateFavorites, toggleFavorite } = useFavoriteActions();
  const projectSyncVersion = useEntitySyncStore((s) => s.projectSyncVersion);

  const handleOpenProjectPanel = async (projectId?: string) => {
    if (isCreatingProjectSession) return;
    const projectConfigMode = projectId ? 'view' : 'save';
    setIsCreatingProjectSession(true);
    try {
      const created = await createChatSession();
      const chatId = created.chat_id;
      if (!chatId) throw new Error('Chat session id missing in create response');
      navigate(ROUTE_PATHS.PLAYGROUND, {
        replace: true,
        state: {
          sessionId: chatId,
          chatInitiator: 'journey-page',
          openProjectConfiguration: true,
          projectConfigMode,
          ...(projectId ? { projectId, project_id: projectId } : { initialMessage: 'Hello', projectCreationTriggeredBy: 'projects_page_create_project' }),
        },
      });
    } catch (error) {
      console.error('[ProjectsPage] Failed to open project panel:', error);
    } finally {
      setIsCreatingProjectSession(false);
    }
  };

  useEffect(() => {
    const fetchProjects = async () => {
      setLoading(true);
      setError(null);
      try {
        const [projectsResult, favoriteItems] = await Promise.all([
          listProjects(),
          listFavorites('project'),
        ]);
        hydrateFavorites(favoriteItems);
        setProjects(
          projectsResult.all.map((p) => mapApiProjectToProject(p, currentUserId)),
        );
      } catch (err) {
        console.error('Failed to fetch projects:', err);
        setError(err instanceof Error ? err.message : 'Failed to load projects');
      } finally {
        setLoading(false);
      }
    };

    void fetchProjects();
  }, [hydrateFavorites, listFavorites, listProjects, projectSyncVersion, currentUserId]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (!openDropdownId) return;
      const dropdownElement = dropdownRefs.current[openDropdownId];
      if (dropdownElement && !dropdownElement.contains(event.target as Node)) {
        setOpenDropdownId(null);
      }
    };

    if (openDropdownId) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [openDropdownId]);

  const getFilteredProjects = () => {
    let filtered = [...projects];

    // Apply filter
    if (activeFilter === 'created-by-me') {
      filtered = filtered.filter((p) => p.createdByMe);
    } else if (activeFilter === 'assigned-to-me') {
      filtered = filtered.filter((p) => p.assignedToMe);
    }

    // Apply search
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      filtered = filtered.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.associatedEntity.toLowerCase().includes(q)
      );
    }

    return filtered;
  };

  const filteredProjects = getFilteredProjects();
  const allCount = projects.length;
  const createdByMeCount = projects.filter((p) => p.createdByMe).length;
  const assignedToMeCount = projects.filter((p) => p.assignedToMe).length;

  // Avatar background colors matching the design
  const avatarColors = [
    'bg-emerald-300/20', // Mint green
    'bg-blue-100', // Light blue
    'bg-yellow-100', // Light yellow
    'bg-pink-300/20', // Light pink
    'bg-purple-300/20', // Light purple
  ];

  const getAvatarColor = (index: number) => {
    return avatarColors[index % avatarColors.length];
  };

  const handleFavoriteToggle = useCallback(async (projectId: string) => {
    const targetProject = projects.find((p) => p.id === projectId);
    if (!targetProject) return;

    const result = await toggleFavorite({
      entityType: 'project',
      entityId: projectId,
      currentIsFavorite: favoritedProjectIds.has(projectId),
      title: targetProject.title ?? 'Project',
    });

    if (!result.ok) {
      console.error('Failed to update favorite: project', projectId);
    }
    setFavoriteToast(result.toast);
  }, [favoritedProjectIds, projects, toggleFavorite]);

  const performProjectArchive = useCallback(
    async ({ projectId, projectName }: { projectId: string; projectName?: string | null }) => {
      try {
        await archiveProject(projectId);
        syncDeletionSuccess({ entityType: 'project', entityId: projectId });
        setProjects((prev) => prev.filter((p) => p.id !== projectId));
        setFavoriteToast({
          title: `${projectName?.trim() || 'Untitled'} project moved to archive.`,
          variant: 'info',
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'failed to move project to archive.';
        setFavoriteToast({
          title: message,
          variant: 'error',
        });
        throw err;
      } finally {
        setOpenDropdownId(null);
      }
    },
    [archiveProject]
  );

  const {
    deleteTarget: projectDeleteTarget,
    isDeleteDialogOpen: isProjectDeleteDialogOpen,
    isDeleting: isDeletingProject,
    requestDeleteConfirmation: requestProjectArchiveConfirmation,
    closeDeleteConfirmation: closeProjectDeleteConfirmation,
    confirmDelete: confirmProjectDelete,
  } = useProjectDeleteConfirmation(performProjectArchive);

  return (
    <>
      <TransparentSection>
        {/* Header */}
        <div className="flex items-center justify-between px-8 pt-5 pb-0">
          <header>
            <h1 className="text-[28px] font-normal text-text-primary">
              {tPages('projects?.title')}
            </h1>
            <p className="text-sm leading-5 text-text-secondary">
              {tPages('projects?.subtitle')}
            </p>
          </header>
          <button
            className="px-5 py-2.5 rounded-xl inline-flex justify-start items-center gap-2 transition-opacity hover:opacity-90 disabled:opacity-60"
            style={{ background: 'var(--gradient-reinvent)' }}
            disabled={isCreatingProjectSession}
            onClick={() => void handleOpenProjectPanel()}
          >
            <img src={FolderIcon} className="w-4 h-4" alt={tPages('projects?.aria?.folderIcon')} />
            <div className="text-center justify-center text-white text-sm font-medium font-['Inter'] leading-5">
              {tPages('projects?.createProject')}
            </div>
          </button>
        </div>

        {/* Search and View Controls */}
        <div className="flex items-center justify-between px-8 py-5">
          <div className="flex items-center gap-3 flex-1">
            <div className="relative flex-1">
              <img
                src={SearchSvg}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4"
                alt={tPages('projects?.aria?.searchIcon')}
              />
              <input
                type="text"
                placeholder={tPages('projects?.searchPlaceholder')}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-lg border border-border-default bg-bg-default py-2.5 pl-11 pr-4 text-[15px] text-text-primary placeholder-text-secondary focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="flex items-center gap-8 px-8">
          <button
            onClick={() => setActiveFilter('all')}
            className={`relative pb-4 text-[15px] font-medium transition-colors ${
              activeFilter === 'all'
                ? 'text-text-primary'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            {tPages('projects?.filters?.all')}{' '}
            <span className="ml-1.5 inline-flex items-center justify-center px-2 py-0.5 bg-bg-muted rounded-full">
              <span className="text-center text-text-secondary text-xs font-medium leading-4">
                {formatTabCount(allCount)}
              </span>
            </span>
            {activeFilter === 'all' && (
              <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary" />
            )}
          </button>
          <button
            onClick={() => setActiveFilter('created-by-me')}
            className={`relative pb-4 text-[15px] font-medium transition-colors ${
              activeFilter === 'created-by-me'
                ? 'text-text-primary'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            {tPages('projects?.filters?.createdByMe')}{' '}
            <span className="ml-1.5 inline-flex items-center justify-center px-2 py-0.5 bg-bg-muted rounded-full">
              <span className="text-center text-text-secondary text-xs font-medium leading-4">
                {formatTabCount(createdByMeCount)}
              </span>
            </span>
            {activeFilter === 'created-by-me' && (
              <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary" />
            )}
          </button>
          <button
            onClick={() => setActiveFilter('assigned-to-me')}
            className={`relative pb-4 text-[15px] font-medium transition-colors ${
              activeFilter === 'assigned-to-me'
                ? 'text-text-primary'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            {tPages('projects?.filters?.assignedToMe')}{' '}
            <span className="ml-1.5 inline-flex items-center justify-center px-2 py-0.5 bg-bg-muted rounded-full">
              <span className="text-center text-text-secondary text-xs font-medium leading-4">
                {formatTabCount(assignedToMeCount)}
              </span>
            </span>
            {activeFilter === 'assigned-to-me' && (
              <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary" />
            )}
          </button>
        </div>

        {/* Project Cards Grid */}
        <div className="flex-1 overflow-auto px-8 py-6">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <p className="text-text-secondary">Loading projects...</p>
            </div>
          ) : error ? (
            <div className="flex items-center justify-center py-12">
              <p className="text-red-500">Error: {error}</p>
            </div>
          ) : filteredProjects.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              {searchQuery.trim().length > 0 ? (
                <>
                  <img
                    src={noActivityLogIcon}
                    alt={tEmpty('projects?.imageAlt')}
                    width={80}
                    height={80}
                    className="mb-6 mx-auto"
                  />
                  <p className="text-[15px] font-semibold text-text-primary">{tEmpty('projects?.noResultsTitle')}</p>
                  <p className="mt-1 text-sm text-text-secondary">
                    {tEmpty('projects?.noResultsForQuery', { query: searchQuery.trim() })}
                  </p>
                </>
              ) : (
                <>
                  <img
                    src={noActivityLogIcon}
                    alt={tEmpty('projects?.imageAlt')}
                    width={80}
                    height={80}
                    className="mb-6 mx-auto"
                  />
                  <p className="text-[15px] font-semibold text-text-primary">{tEmpty('projects?.emptyTitle')}</p>
                  <p className="mt-1 text-sm text-text-secondary">{tEmpty('projects?.emptySubtitle')}</p>
                </>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredProjects.map((project) => (
                <Link
                  key={project.id}
                  to={`${ROUTE_PATHS.HOME}/projects/${project.id}`}
                  className="group relative flex w-full cursor-pointer flex-col rounded-lg border border-border-default bg-bg-default p-6 shadow-sm transition-all hover:border-transparent hover:shadow-card hover:[background:linear-gradient(var(--color-bg-default),var(--color-bg-default))_padding-box,linear-gradient(90deg,#46AFB8,#E5B659)_border-box]"
                >
                  {/* Action Icons - Top Right (always visible) */}
                  <div className="absolute right-4 top-6 flex items-center gap-0 opacity-100">
                    <button
                      type="button"
                      className="flex size-8 items-center justify-center rounded text-text-secondary hover:bg-bg-muted hover:text-text-primary transition-colors"
                      aria-label={tPages('projects?.aria?.viewProject')}
                      onClick={(e) => {
                        e.stopPropagation();
                        e.preventDefault();
                        navigate(`${ROUTE_PATHS.HOME}/projects/${project.id}`);
                      }}
                    >
                      <img src={EyeIcon} className="w-4 h-4" alt={tPages('projects?.aria?.viewProject')} />
                    </button>
                    <button
                      type="button"
                      className="flex size-8 items-center justify-center rounded text-text-secondary hover:bg-bg-muted hover:text-text-primary transition-colors"
                      aria-label={
                        favoritedProjectIds.has(project.id)
                          ? tPages('projects?.aria?.removeFromFavorites')
                          : tPages('projects?.aria?.addToFavorites')
                      }
                      onClick={(e) => {
                        e.stopPropagation();
                        e.preventDefault();
                        void handleFavoriteToggle(project.id);
                      }}
                    >
                      <img
                        src={favoritedProjectIds.has(project.id) ? BookmarkCheckIcon : BookmarkIcon}
                        className="w-4 h-4"
                        alt={
                          favoritedProjectIds.has(project.id)
                            ? tPages('projects?.aria?.removeFromFavorites')
                            : tPages('projects?.aria?.addToFavorites')
                        }
                      />
                    </button>
                    <div className="relative" ref={(el) => (dropdownRefs.current[project.id] = el)}>
                      <button
                        type="button"
                        className="flex size-8 items-center justify-center rounded text-text-secondary hover:bg-bg-muted hover:text-text-primary transition-colors"
                        aria-label={tPages('projects?.aria?.moreOptions')}
                        onClick={(e) => {
                          e.stopPropagation();
                          e.preventDefault();
                          setOpenDropdownId(openDropdownId === project.id ? null : project.id);
                        }}
                      >
                        <img src={DotsVerticalIcon} className="w-4 h-4" alt={tPages('projects?.aria?.moreOptions')} />
                      </button>
                      {openDropdownId === project.id && (
                        <div
                          className="absolute right-0 top-9 w-28 rounded bg-bg-white shadow-[0px_4px_10px_0px_rgba(0,0,0,0.09)] outline outline-1 outline-offset-[-1px] outline-border-default"
                          style={{ zIndex: 'var(--z-dropdown)' }}
                        >
                          <div className="flex flex-col gap-0.5 p-1.5">
                            <button
                              type="button"
                              className="h-7 w-full rounded px-2 py-1.5 text-left text-xs font-normal leading-4 text-text-primary transition-colors hover:bg-bg-muted disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent"
                              onClick={(e) => {
                                e.stopPropagation();
                                e.preventDefault();
                                if (!project.canEdit) return;
                                setOpenDropdownId(null);
                                navigate(`${ROUTE_PATHS.HOME}/projects/${project.id}`, {
                                  state: { shouldEditOnLoad: true },
                                });
                              }}
                              disabled={!project.canEdit}
                              aria-disabled={!project.canEdit}
                              title={
                                project.canEdit
                                  ? undefined
                                  : 'Only the Owner or an Editor can edit this project'
                              }
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="h-7 w-full rounded px-2 py-1.5 text-left text-xs font-normal leading-4 text-text-primary transition-colors hover:bg-bg-muted disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent"
                              onClick={(e) => {
                                e.stopPropagation();
                                e.preventDefault();
                                if (!project.createdByMe) return;
                                setOpenDropdownId(null);
                                requestProjectArchiveConfirmation({
                                  projectId: project.id,
                                  projectName: project.title,
                                });
                              }}
                              disabled={
                                !project.createdByMe ||
                                (isDeletingProject && projectDeleteTarget?.projectId === project.id)
                              }
                              aria-disabled={
                                !project.createdByMe ||
                                (isDeletingProject && projectDeleteTarget?.projectId === project.id)
                              }
                              title={
                                project.createdByMe
                                  ? undefined
                                  : 'Only the Project Owner can archive this project'
                              }
                            >
                              {isDeletingProject && projectDeleteTarget?.projectId === project.id
                                ? t('archiving')
                                : t('archive')}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Folder Icon - Top Left */}
                  <div className="mb-4 flex items-start">
                    <div className="flex size-11 items-center justify-center rounded-lg bg-bg-muted">
                      <img src={FolderOpenIcon} className="w-5 h-5" alt={tPages('projects?.aria?.folderIcon')} />
                    </div>
                  </div>

                  {/* Project Title */}
                  <h3 className="mb-2 text-[16px] font-medium leading-tight tracking-[-0.16px] text-text-primary">
                    {project.title}
                  </h3>

                  {/* Description */}
                  <p className="mb-4 line-clamp-2 text-[14px] leading-relaxed text-text-secondary">
                    {project.description}
                  </p>

                  {/* Associated Entity & Date */}
                  {(project.associatedEntity.trim().length > 0 ||
                    project.date.trim().length > 0) && (
                    <div className="mb-4 flex items-center gap-1.5 text-[14px] text-text-secondary">
                      {project.associatedEntity.trim().length > 0 && (
                        <span>{project.associatedEntity}</span>
                      )}
                      {project.associatedEntity.trim().length > 0 &&
                        project.date.trim().length > 0 && <span className="mx-1">•</span>}
                      {project.date.trim().length > 0 && (
                        <>
                          <img src={CalendarIcon} className="w-3.5 h-3.5" alt={tPages('projects?.aria?.calendarIcon')} />
                          <span>{project.date}</span>
                        </>
                      )}
                    </div>
                  )}

                  {/* Team Members & Navigation Arrow */}
                  <div className="mt-auto flex items-center justify-between">
                    <div className="flex items-center -space-x-2">
                      {project.teamMembers.slice(0, 2).map((member, index) => (
                        <AppTooltip key={member.id} content={member.name}>
                          <div
                            className={`w-7 h-7 ${getAvatarColor(index)} rounded-full outline outline-1 outline-offset-[-1px] outline-white inline-flex justify-center items-center`}
                          >
                            <div className="text-center justify-center text-slate-800 text-xs font-medium font-['Inter'] leading-4">
                              {member.initials}
                            </div>
                          </div>
                        </AppTooltip>
                      ))}
                      {project.teamMembers.length > 2 && (
                        <div className="w-7 h-7 bg-yellow-100 rounded-full outline outline-1 outline-offset-[-1px] outline-white inline-flex justify-center items-center">
                          <div className="text-center justify-center text-slate-800 text-xs font-medium font-['Inter'] leading-4">
                            +{project.teamMembers.length - 2}
                          </div>
                        </div>
                      )}
                    </div>
                    <img
                      src={ArrowRightIcon}
                      className="w-5 h-5 opacity-0 group-hover:opacity-100 transition-opacity"
                      alt={tPages('projects?.aria?.openProject')}
                    />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </TransparentSection>
      {favoriteToast && (
        <Toast
          title={favoriteToast.title}
          variant={favoriteToast.variant}
          onClose={() => setFavoriteToast(null)}
        />
      )}

      <ProjectDeleteConfirmationDialog
        isOpen={isProjectDeleteDialogOpen}
        projectName={projectDeleteTarget?.projectName}
        isDeleting={isDeletingProject}
        onCancel={closeProjectDeleteConfirmation}
        promptTitle={tDialog('archiveProject?.title')}
        promptDescription={tDialog('archiveProject?.description')}
        onConfirm={() => {
          void confirmProjectDelete();
        }}
      />
    </>
  );
}