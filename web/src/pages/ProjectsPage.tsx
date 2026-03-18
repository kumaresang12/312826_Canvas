import { useEffect, useState } from 'react';

import type { ListProjectItemWithMetadata } from '../api/session-api';
import { useListProjects } from '../api/session-api';
import ArrowRightIcon from '../icons/arrow-narrow-right.svg';
import BookmarkIcon from '../icons/bookmark.svg';
import CalendarIcon from '../icons/calendar.svg';
import DotsVerticalIcon from '../icons/dots-vertical.svg';
import EyeIcon from '../icons/eye.svg';
import FolderOpenIcon from '../icons/folder-green.svg';
import FolderIcon from '../icons/folder.svg';
import SearchSvg from '../icons/search.svg';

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
  isFavorite?: boolean;
  createdByMe?: boolean;
  assignedToMe?: boolean;
}

/**
 * Format a date string to "MMM YYYY" format (e.g., "Jan 2025")
 */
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

/**
 * Get initials from first and last name
 */
function getInitials(firstName: string, lastName: string): string {
  const first = firstName?.charAt(0)?.toUpperCase() || '';
  const last = lastName?.charAt(0)?.toUpperCase() || '';
  return first + last;
}

/**
 * Convert API project item to component Project format
 */
function mapApiProjectToProject(apiProject: ListProjectItemWithMetadata): Project {
  const teamMembers: TeamMember[] =
    apiProject.team_members?.map((member) => ({
      id: member.id,
      initials: getInitials(member.first_name || '', member.last_name || ''),
      name: `${member.first_name || ''} ${member.last_name || ''}`.trim() || 'Unknown',
    })) || [];

  return {
    id: apiProject.project_id,
    title: apiProject.project_name || '',
    description: apiProject.description || '',
    associatedEntity: apiProject.client || '',
    date: formatDate(apiProject.project_end_date),
    teamMembers,
    isFavorite: false, // API not implemented yet
    createdByMe: apiProject.createdByMe,
    assignedToMe: apiProject.assignedToMe,
  };
}

export default function Projects() {
  const [activeFilter, setActiveFilter] = useState<
    'all' | 'created-by-me' | 'assigned-to-me' | 'favorites'
  >('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const listProjects = useListProjects();

  useEffect(() => {
    const fetchProjects = async () => {
      setLoading(true);
      setError(null);
      try {
        const apiProjects = await listProjects();
        const mappedProjects = apiProjects.map(mapApiProjectToProject);
        setProjects(mappedProjects);
      } catch (err) {
        console.error('Failed to fetch projects:', err);
        setError(err instanceof Error ? err.message : 'Failed to load projects');
      } finally {
        setLoading(false);
      }
    };

    fetchProjects();
  }, [listProjects]);

  const getFilteredProjects = () => {
    let filtered = [...projects];

    // Apply filter
    if (activeFilter === 'created-by-me') {
      filtered = filtered.filter((p) => p.createdByMe);
    } else if (activeFilter === 'assigned-to-me') {
      filtered = filtered.filter((p) => p.assignedToMe);
    } else if (activeFilter === 'favorites') {
      filtered = filtered.filter((p) => p.isFavorite);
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
  const favoritesCount = projects.filter((p) => p.isFavorite).length;

  // Avatar background colors matching the design
  const avatarColors = [
    'bg-emerald-300/20', // Mint green
    'bg-blue-300/20', // Light blue
    'bg-yellow-300/20', // Light yellow
    'bg-pink-300/20', // Light pink
    'bg-purple-300/20', // Light purple
  ];

  const getAvatarColor = (index: number) => {
    return avatarColors[index % avatarColors.length];
  };

  return (
    <div className="w-full h-full min-h-0">
      <div className="h-full w-full min-h-0 flex flex-col overflow-hidden rounded-[12px] border border-border-light bg-bg-default pb-[8px] pl-[16px] pr-[24px] pt-[20px] font-sans">
        {/* Header */}
        <div className="flex items-center justify-between px-8 pt-5 pb-0">
          <div>
            <h1 className="mb-1.5 text-[28px] font-medium leading-tight tracking-[-0.56px] text-text-primary">
              Projects
            </h1>
            <p className="text-sm tracking-[-0.14px] text-text-secondary">
              Manage and track all your transformation initiatives
            </p>
          </div>
          <button
            className="px-5 py-2.5 rounded-xl inline-flex justify-start items-center gap-2 transition-opacity hover:opacity-90"
            style={{ background: 'var(--gradient-reinvent)' }}
          >
            <img src={FolderIcon} className="w-4 h-4" alt="folder" />
            <div className="text-center justify-center text-white text-sm font-medium font-['Inter'] leading-5">
              Create Project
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
                alt="search"
              />
              <input
                type="text"
                placeholder="Search projects or clients..."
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
            All{' '}
            <span className="ml-1.5 inline-flex items-center justify-center px-2 py-0.5 bg-bg-muted rounded-full">
              <span className="text-center text-text-secondary text-xs font-medium leading-4">
                {allCount.toString().padStart(2, '0')}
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
            Created by Me{' '}
            <span className="ml-1.5 inline-flex items-center justify-center px-2 py-0.5 bg-bg-muted rounded-full">
              <span className="text-center text-text-secondary text-xs font-medium leading-4">
                {createdByMeCount.toString().padStart(2, '0')}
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
            Assigned to Me{' '}
            <span className="ml-1.5 inline-flex items-center justify-center px-2 py-0.5 bg-bg-muted rounded-full">
              <span className="text-center text-text-secondary text-xs font-medium leading-4">
                {assignedToMeCount.toString().padStart(2, '0')}
              </span>
            </span>
            {activeFilter === 'assigned-to-me' && (
              <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary" />
            )}
          </button>
          <button
            onClick={() => setActiveFilter('favorites')}
            className={`relative pb-4 text-[15px] font-medium transition-colors ${
              activeFilter === 'favorites'
                ? 'text-text-primary'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            Favorites{' '}
            <span className="ml-1.5 inline-flex items-center justify-center px-2 py-0.5 bg-bg-muted rounded-full">
              <span className="text-center text-text-secondary text-xs font-medium leading-4">
                {favoritesCount.toString().padStart(2, '0')}
              </span>
            </span>
            {activeFilter === 'favorites' && (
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
            <div className="flex items-center justify-center py-12">
              <p className="text-text-secondary">No projects found</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredProjects.map((project) => (
                <div
                  key={project.id}
                  className="group relative flex w-full cursor-pointer flex-col rounded-lg border border-border-default bg-bg-default p-6 shadow-sm transition-all hover:shadow-card"
                >
                  {/* Action Icons - Top Right (always visible) */}
                  <div className="absolute right-4 top-6 flex items-center gap-0 opacity-100">
                    <button
                      type="button"
                      className="flex size-8 items-center justify-center rounded text-text-secondary hover:bg-bg-muted hover:text-text-primary transition-colors"
                      aria-label="View project"
                      onClick={(e) => {
                        e.stopPropagation();
                        // Handle view action
                      }}
                    >
                      <img src={EyeIcon} className="w-4 h-4" alt="View project" />
                    </button>
                    <button
                      type="button"
                      className="flex size-8 items-center justify-center rounded text-text-secondary hover:bg-bg-muted hover:text-text-primary transition-colors"
                      aria-label={project.isFavorite ? 'Remove from favorites' : 'Add to favorites'}
                      onClick={(e) => {
                        e.stopPropagation();
                        // Handle favorite toggle
                      }}
                    >
                      <img
                        src={BookmarkIcon}
                        className="w-4 h-4"
                        alt={project.isFavorite ? 'Remove from favorites' : 'Add to favorites'}
                      />
                    </button>
                    <button
                      type="button"
                      className="flex size-8 items-center justify-center rounded text-text-secondary hover:bg-bg-muted hover:text-text-primary transition-colors"
                      aria-label="More options"
                      onClick={(e) => {
                        e.stopPropagation();
                        // Handle more options
                      }}
                    >
                      <img src={DotsVerticalIcon} className="w-4 h-4" alt="More options" />
                    </button>
                  </div>

                  {/* Folder Icon - Top Left */}
                  <div className="mb-4 flex items-start">
                    <div className="flex size-11 items-center justify-center rounded-lg bg-bg-muted">
                      <img src={FolderOpenIcon} className="w-5 h-5" alt="folder" />
                    </div>
                  </div>

                  {/* Project Title */}
                  <h3 className="mb-2 text-[16px] font-semibold leading-tight tracking-[-0.16px] text-text-primary">
                    {project.title}
                  </h3>

                  {/* Description */}
                  <p className="mb-4 line-clamp-2 text-[14px] leading-relaxed text-text-secondary">
                    {project.description}
                  </p>

                  {/* Associated Entity & Date */}
                  <div className="mb-4 flex items-center gap-1.5 text-[14px] text-text-secondary">
                    <span>{project.associatedEntity}</span>
                    <span className="mx-1">•</span>
                    <img src={CalendarIcon} className="w-3.5 h-3.5" alt="calendar" />
                    <span>{project.date}</span>
                  </div>

                  {/* Team Members & Navigation Arrow */}
                  <div className="mt-auto flex items-center justify-between">
                    <div className="flex items-center -space-x-2">
                      {project.teamMembers.slice(0, 2).map((member, index) => (
                        <div
                          key={member.id}
                          className={`w-7 h-7 ${getAvatarColor(index)} rounded-full outline outline-1 outline-offset-[-1px] outline-white inline-flex justify-center items-center`}
                          title={member.name}
                        >
                          <div className="text-center justify-center text-slate-800 text-xs font-medium font-['Inter'] leading-4">
                            {member.initials}
                          </div>
                        </div>
                      ))}
                      {project.teamMembers.length > 2 && (
                        <div className="w-7 h-7 bg-yellow-300/20 rounded-full outline outline-1 outline-offset-[-1px] outline-white inline-flex justify-center items-center">
                          <div className="text-center justify-center text-slate-800 text-xs font-medium font-['Inter'] leading-4">
                            +{project.teamMembers.length - 2}
                          </div>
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

        {/* Footer */}
      </div>
    </div>
  );
}
