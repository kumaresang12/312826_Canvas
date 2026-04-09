import { EllipseLoader, Toast } from '@reinvention-ai/canvas-core';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  LuArrowDown,
  LuArrowRight,
  LuArrowUp,
  LuArrowUpDown,
  LuChevronLeft,
  LuChevronRight,
  LuGitBranch,
  LuList,
  LuSearch,
  LuSlidersHorizontal,
  LuUndo2,
} from 'react-icons/lu';
import { useNavigate } from 'react-router-dom';

import {
  useCreateChatSession,
  useGetWorklistFilters,
  useListWorklistTasks,
  useUpdateWorklistTask,
  type WorklistTaskItem,
} from '../api/session-api';
import noActivityLogIcon from '../icons/No_activity_log.svg';
import { useTheme } from '../contexts/ThemeProvider';
import { useEntitySyncStore } from '../stores/useEntitySyncStore';

type TaskType = 'Review' | 'Approve' | 'Input Required';
type TaskStatus = 'Completed' | 'Mark as Completed';
type SortField = 'client' | 'projectTitle' | 'stepTask' | 'taskType';

const sortFieldToApiField: Record<SortField, string> = {
  client: 'client_name',
  projectTitle: 'project_name',
  stepTask: 'step_name',
  taskType: 'task_type',
};
type SortDirection = 'asc' | 'desc';

interface WorklistItem {
  task_id: string;
  step_id:string;
  id: string;
  projectTitle: string;
  stepTask: string;
  client: string;
  taskType: TaskType;
  status: TaskStatus;
  journey_ids: string;
  projectId: string;
}

const normalizeTaskType = (taskType: string): TaskType => {
  const normalized = taskType?.trim().toLowerCase();

  if (normalized === 'approve' || normalized === 'Approve') {
    return 'Approve';
  }

  if (normalized === 'provide input' || normalized === 'input required') {
    return 'Input Required';
  }

  return 'Review';
};

const normalizeStatus = (status: string): TaskStatus => {
  const normalized = status?.trim().toLowerCase();
  return normalized === 'completed' ? 'Completed' : 'Mark as Completed';
};

const mapApiTaskToWorklistItem = (task: WorklistTaskItem): WorklistItem => ({
  task_id: task.task_id,
  id: task.chat_id,
  step_id:task.step_id,
  projectTitle: task.project_name,
  stepTask: task.step_name,
  client: task.client_name,
  taskType: normalizeTaskType(task.task_type),
  // Prefer `task_status` from API but fall back to `status` for backward compatibility
  status: normalizeStatus(task.task_status ?? task.status ?? ''),
  journey_ids: task.journey_id,
  projectId: task.project_id,
});

const taskTypeDotColor: Record<TaskType, string> = {
  Review: 'bg-info',
  Approve: 'bg-danger',
  'Input Required': 'bg-primary',
};

const statusClassName: Record<TaskStatus, string> = {
  Completed: 'bg-success-light text-success-text',
  'Mark as Completed': 'bg-bg-muted text-text-secondary',
};

const markAsCompletedButtonClassName =
  'inline-flex rounded-md border border-border-default bg-bg-white px-3 py-1 text-xs font-medium text-text-secondary transition hover:bg-bg-muted';

export default function WorklistView() {
  const { mode } = useTheme();
  const navigate = useNavigate();
  const listWorklistTasks = useListWorklistTasks(); // TODO: restore for real API
  const getWorklistFilters = useGetWorklistFilters(); // TODO: restore for real API
  const filterAreaRef = useRef<HTMLDivElement | null>(null);
  const [items, setItems] = useState<WorklistItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filterClients, setFilterClients] = useState<string[]>([]);
  const [filterProjects, setFilterProjects] = useState<string[]>([]);
  const [filterTasks, setFilterTasks] = useState<TaskType[]>([]);
  const [apiTotal, setApiTotal] = useState(0);
  const [apiTotalTask, setApiTotalTask] = useState(0);
  const [apiOffset, setApiOffset] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [selectedClients, setSelectedClients] = useState<string[]>([]);
  const [selectedProjects, setSelectedProjects] = useState<string[]>([]);
  const [selectedTasks, setSelectedTasks] = useState<TaskType[]>([]);
  const [resultsPerPage, setResultsPerPage] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);
  const [statusById, setStatusById] = useState<Record<string, TaskStatus>>({});
  const [sortField, setSortField] = useState<SortField | null>(null);
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');
  const [retryCount, setRetryCount] = useState(0);
  const [toastMessage, setToastMessage] = useState<{ title: string; visible: boolean } | null>(
    null
  );
  // Filters that have been committed to the API (set when Apply is clicked)
  const [appliedFilters, setAppliedFilters] = useState<{
    project_ids: string[];
    task_types: string[];
  }>({ project_ids: [], task_types: [] });
  // Map of project_name → project_id built from loaded tasks
  const [projectNameToId, setProjectNameToId] = useState<Record<string, string>>({});
  const lastProjectUpdate = useEntitySyncStore((s) => s.lastProjectUpdate);
  const lastActivityRef = useRef<number>(Date.now());
  const createChatSession = useCreateChatSession();
  const patchWorklistTask = useUpdateWorklistTask();
  // Debounce searchQuery → debouncedQuery (3 s); also fired immediately on Enter
  useEffect(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = setTimeout(() => {
      setDebouncedQuery(searchQuery.trim());
    }, 2000);
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, [searchQuery]);

  useEffect(() => {
    let isCancelled = false;

    getWorklistFilters()
      .then((data) => {
        if (isCancelled) return;
        setFilterClients([...data.client_names].sort((a, b) => a.localeCompare(b)));
        setFilterProjects([...data.project_names].sort((a, b) => a.localeCompare(b)));
        setFilterTasks(
          data.task_types.map(normalizeTaskType).filter((t, i, arr) => arr.indexOf(t) === i)
        );
      })
      .catch((err) => {
        if (!isCancelled) console.error('Failed to fetch worklist filters:', err);
      });

    return () => {
      isCancelled = true;
    };
  }, [getWorklistFilters]);

useEffect(() => {
    lastActivityRef.current = Date.now();
  }, [debouncedQuery, selectedClients, selectedProjects, selectedTasks, currentPage, resultsPerPage, appliedFilters.project_ids, appliedFilters.task_types, sortField, sortDirection]);

  // Auto-refresh if idle for 60s
  useEffect(() => {
    const id = setInterval(() => {
      const now = Date.now();
      if (now - lastActivityRef.current >= 60000) {
        setRetryCount((c) => c + 1);
      }
    }, 60000);

    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!lastProjectUpdate || lastProjectUpdate.kind !== 'renamed') return;
    const { projectId, project_name, previous_project_name } = lastProjectUpdate;
    setItems((prev) =>
      prev.map((item) =>
        item.projectId === projectId ? { ...item, projectTitle: project_name } : item
      )
    );
    if (previous_project_name) {
      setFilterProjects((prev) =>
        prev.map((n) => (n === previous_project_name ? project_name : n))
      );
      setSelectedProjects((prev) =>
        prev.map((n) => (n === previous_project_name ? project_name : n))
      );
    }
  }, [lastProjectUpdate]);

  

  const toggleRowStatus = async (taskId: string, projectTitle: string = "", status: string) => {
    try {
      const resp = await patchWorklistTask(taskId, {task_status: status});
      const respStatus = String(resp?.status ?? '').toLowerCase();

      if (respStatus === 'completed') {
        setStatusById((prev) => ({ ...prev, [taskId]: 'Completed' }));
        setToastMessage({ title: `${projectTitle} marked as completed`, visible: true });
      } else if (respStatus === 'pending') {
        setStatusById((prev) => ({ ...prev, [taskId]: 'Mark as Completed' }));
        setToastMessage({ title: `${projectTitle} marked as pending`, visible: true });
      } else {
        // API returned unexpected status — show it but don't change local status
        setToastMessage({ title: `Task status: ${resp?.status ?? 'unknown'}`, visible: true });
      }
    } catch (err) {
      console.error('Failed to update task status:', err);
      setToastMessage({ title: 'Unable to update worklist task. Please try again', visible: true });
    }
  };

  const toggleTaskFilter = (value: TaskType) => {
    setSelectedTasks((prev) =>
      prev.includes(value) ? prev.filter((item) => item !== value) : [...prev, value]
    );
  };

  const clearFilters = () => {
    setSelectedClients([]);
    setSelectedProjects([]);
    setSelectedTasks([]);
    setAppliedFilters({ project_ids: [], task_types: [] });
    setCurrentPage(1);
  };

  const handleApplyFilters = () => {
    // Resolve project IDs from selected project names using the map built from loaded tasks
    const resolvedProjectIds = selectedProjects
      .map((name) => projectNameToId[name])
      .filter((id): id is string => Boolean(id));
    setAppliedFilters({
      project_ids: resolvedProjectIds,
      task_types: selectedTasks,
    });
    setCurrentPage(1);
    setIsFilterOpen(false);
  };

  const handleSort = (field: SortField) => {
    setCurrentPage(1);
    if (sortField === field) {
      setSortDirection((prevDirection) => (prevDirection === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  useEffect(() => {
    let isCancelled = false;

    const fetchTasks = async () => {
      setIsLoading(true);
      setLoadError(null);

      try {
        const offset = (currentPage - 1) * resultsPerPage;
        const response = await listWorklistTasks({
          limit: resultsPerPage,
          offset,
          project_ids: appliedFilters.project_ids.length > 0 ? appliedFilters.project_ids : undefined,
          task_types: appliedFilters.task_types.length > 0 ? appliedFilters.task_types : undefined,
          q: debouncedQuery.length > 0 ? debouncedQuery : undefined,
          sort_by: sortField ? sortFieldToApiField[sortField] : undefined,
          sort_order: sortField ? sortDirection : undefined,
        });
        const mappedItems = response.tasks.map(mapApiTaskToWorklistItem);

        if (isCancelled) return;

        setItems(mappedItems);
        setApiTotalTask(response?.total_tasks ?? response.total ?? 0);
        setApiTotal(response.total);
        setApiOffset(response.offset);
        setStatusById(Object.fromEntries(mappedItems.map((item) => [item.task_id, item.status])));
        // Build / merge project name → id map from returned tasks
        lastActivityRef.current = Date.now();
        setProjectNameToId((prev) => {
          const next = { ...prev };
          response.tasks.forEach((t) => {
            if (t.project_name && t.project_id) next[t.project_name] = t.project_id;
          });
          return next;
        });
      } catch (error) {
        if (isCancelled) return;

        console.error('Failed to fetch worklist tasks:', error);
        setLoadError(error instanceof Error ? error.message : 'Failed to load worklist tasks');
      } finally {
        if (!isCancelled) setIsLoading(false);
      }
    };

    fetchTasks();

    return () => {
      isCancelled = true;
    };
  }, [listWorklistTasks, currentPage, resultsPerPage, appliedFilters, debouncedQuery, sortField, sortDirection, retryCount]);

  const filteredItems = useMemo(() => {
    const query = searchQuery?.trim().toLowerCase();

    return items.filter((item) => {
      // Keyword-based search across visible fields: Project title, Client, Step/Tasks, Task type
      const searchableText = [item.projectTitle, item.client, item.stepTask, item.taskType]
        .join(' ')
        .toLowerCase();

      const matchesSearch = query.length === 0 || searchableText.includes(query);
      const matchesClient =
        selectedClients.length === 0 ||
        selectedClients.some((client) => {
          const normalizedClient = client.toLowerCase();
          const normalizedItemClient = item.client.toLowerCase();

          return (
            normalizedItemClient.includes(normalizedClient) ||
            normalizedClient.includes(normalizedItemClient)
          );
        });
      const matchesProject =
        selectedProjects.length === 0 ||
        selectedProjects.some((project) => {
          const normalizedProject = project.toLowerCase();

          return (
            item.projectTitle.toLowerCase().includes(normalizedProject) ||
            item.stepTask.toLowerCase().includes(normalizedProject) ||
            item.client.toLowerCase().includes(normalizedProject)
          );
        });
      const matchesTask = selectedTasks.length === 0 || selectedTasks.includes(item.taskType);

      return matchesSearch && matchesClient && matchesProject && matchesTask;
    });
  }, [items, searchQuery, selectedClients, selectedProjects, selectedTasks]);

  const totalPages = Math.max(1, Math.ceil(apiTotal / resultsPerPage));
  const displayStart = apiTotal === 0 ? 0 : apiOffset + 1;
  const displayEnd = Math.min(apiOffset + filteredItems.length, apiTotal);

  // Pagination window: compute up to 5 page buttons according to rules
  const getPageWindow = (cur: number, total: number) => {
    if (total <= 5) return Array.from({ length: total }, (_, i) => i + 1);

    // Try to center current page in 3rd position when possible
    let start = cur - 2;
    let end = start + 4;

    if (start < 1) {
      start = 1;
      end = 5;
    }

    if (end > total) {
      end = total;
      start = Math.max(1, end - 4);
    }

    return Array.from({ length: end - start + 1 }, (_, i) => start + i);
  };

  const pageWindow = useMemo(() => getPageWindow(currentPage, totalPages), [
    currentPage,
    totalPages,
  ]);

  // Internal page change handler used by prev/next and page buttons
  const onPageChange = (page: number) => {
    setCurrentPage(page);
  };

  useEffect(() => {
    setCurrentPage(1);
  }, [resultsPerPage]);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  useEffect(() => {
    if (!isFilterOpen) {
      return;
    }

    const handleClickOutside = (event: MouseEvent | TouchEvent) => {
      if (
        filterAreaRef.current &&
        event.target instanceof Node &&
        !filterAreaRef.current.contains(event.target)
      ) {
        setIsFilterOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, [isFilterOpen]);

    

  const openTaskInPlayground = async (item: WorklistItem) => {
     let chatId = item?.id ?? "";
    try {
      if(chatId === ""){
      // 1) Create chat session for project
      const chatResp = await createChatSession({ project_id: item.projectId, journey_ids: [item.journey_ids] });
      chatId = ((chatResp as { chat_id?: string })?.chat_id) ?? "";

      if (!chatId) {
        throw new Error('Missing chat_id from create chat response');
      }

      // 2) Patch the worklist task to attach the chat_id
      await patchWorklistTask(item.task_id, { chat_id: chatId });
      }
     
      // 3) Navigate to playground with new chat id
     navigate(`/playground/${chatId}`, {
      state: {
        sessionId: chatId,
        journey_ids: item.journey_ids ?? [],
        project_id: item.projectId,
        projectId: item.projectId,
        task_id: item.task_id,
        step_id: item.step_id,
        step_name: item.stepTask,
      },
    });
    } catch (err) {
      console.error('Failed to create/link chat session:', err);
      setToastMessage({ title: 'Unable to open session. Please try again', visible: true });
    }
  };

  return (
    <section className="h-full w-full overflow-auto bg-bg-default px-5 py-5 sm:px-6 lg:px-8">
      <div className="flex w-full min-w-0 flex-col gap-4">
        <header>
          <h1 className="text-[28px] font-normal text-text-primary">My Worklist</h1>
          <p className="text-sm leading-5 text-text-secondary">
            Tasks assigned to you across all projects
          </p>
        </header>

        {!isLoading && apiTotalTask === 0 ? (
          <div className="flex grow items-center justify-center py-40">
            <div className="text-center">
              <img
                src={noActivityLogIcon}
                alt="No tasks"
                width={80}
                height={80}
                className="mb-6 mx-auto"
              />
              <h2 className="text-[20px] font-semibold text-text-primary">No tasks assigned yet!</h2>
              <p className="mt-2 text-sm text-text-secondary">You don&apos;t have any task assigned right now.</p>
            </div>
          </div>
        ) : (
          <>
        <div ref={filterAreaRef} className="relative flex flex-wrap items-center gap-3">
          <label className="relative min-w-[280px] flex-1">
            <LuSearch
              size={16}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  if (debounceTimerRef.current) {
                    clearTimeout(debounceTimerRef.current);
                  }
                  setDebouncedQuery(searchQuery.trim());
                }
              }}
              placeholder="Search projects or clients..."
              className="h-10 w-full rounded-lg border border-border-default bg-bg-white pl-9 pr-3 text-sm text-text-primary outline-none transition focus:border-primary"
            />
          </label>

          <button
            type="button"
            aria-label="Filter"
            onClick={() => setIsFilterOpen((prev) => !prev)}
            className={`inline-flex h-10 w-10 items-center justify-center rounded-lg border bg-bg-white text-text-secondary transition hover:bg-bg-muted ${
              isFilterOpen ? 'border-text-primary text-text-primary' : 'border-border-default'
            }`}
          >
            <LuSlidersHorizontal size={16} />
          </button>

          <div className="inline-flex overflow-hidden rounded-lg border border-border-default bg-bg-white">
            <button
              type="button"
              aria-label="List view"
              aria-pressed={true}
              className="inline-flex h-10 w-10 items-center justify-center bg-bg-muted text-text-primary transition hover:bg-bg-hover"
            >
              <LuList size={16} />
            </button>
            <button
              type="button"
              aria-label="Hierarchy view"
              aria-pressed={false}
              className="inline-flex h-10 w-10 items-center justify-center border-l border-border-default text-text-secondary transition hover:bg-bg-muted"
            >
              <LuGitBranch size={16} />
            </button>
          </div>

          {isFilterOpen && (
            <div className="absolute right-0 top-14 z-20 w-full max-w-[700px] rounded-2xl border border-border-default bg-bg-white p-6 shadow-dropdown">
              <h3 className="text-h3 font-normal text-text-primary">Filters</h3>
              <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
                <div className="md:pr-5 md:border-r md:border-border-default">
                  <p className="text-[12px] font-normal uppercase tracking-wide text-text-secondary">
                    CLIENT
                  </p>
                  <div className="mt-3 max-h-52 space-y-2 overflow-auto pr-2">
                    {filterClients.map((client) => (
                      <label
                        key={client}
                        className="flex cursor-pointer items-center gap-3 text-body-md text-text-primary"
                      >
                        <input
                          type="checkbox"
                          checked={selectedClients.includes(client)}
                          onChange={() =>
                            setSelectedClients((prev) =>
                              prev.includes(client)
                                ? prev.filter((item) => item !== client)
                                : [...prev, client]
                            )
                          }
                          className="sr-only"
                        />
                        <span
                          className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[4px] border transition-colors ${
                            selectedClients.includes(client)
                              ? 'border-accent-teal bg-accent-teal'
                              : 'border-[#cfcfcf] bg-bg-white'
                          }`}
                        >
                          {selectedClients.includes(client) && (
                            <svg width="11" height="8" viewBox="0 0 11 8" fill="none">
                              <path
                                d="M1 4L4 7L10 1"
                                stroke="white"
                                strokeWidth="1.5"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            </svg>
                          )}
                        </span>
                        <span className="leading-6">{client}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="md:px-5 md:border-r md:border-border-default">
                  <p className="text-[12px] font-normal uppercase tracking-wide text-text-secondary">
                    PROJECT
                  </p>
                  <div className="mt-3 max-h-52 space-y-2 overflow-auto pr-2">
                    {filterProjects.map((project) => (
                      <label
                        key={project}
                        className="flex cursor-pointer items-center gap-3 text-body-md text-text-primary"
                      >
                        <input
                          type="checkbox"
                          checked={selectedProjects.includes(project)}
                          onChange={() =>
                            setSelectedProjects((prev) =>
                              prev.includes(project)
                                ? prev.filter((item) => item !== project)
                                : [...prev, project]
                            )
                          }
                          className="sr-only"
                        />
                        <span
                          className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[4px] border transition-colors ${
                            selectedProjects.includes(project)
                              ? 'border-accent-teal bg-accent-teal'
                              : 'border-[#cfcfcf] bg-bg-white'
                          }`}
                        >
                          {selectedProjects.includes(project) && (
                            <svg width="11" height="8" viewBox="0 0 11 8" fill="none">
                              <path
                                d="M1 4L4 7L10 1"
                                stroke="white"
                                strokeWidth="1.5"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            </svg>
                          )}
                        </span>
                        <span className="leading-6">{project}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="md:pl-5">
                  <p className="text-[12px] font-normal uppercase tracking-wide text-text-secondary">
                    TASK
                  </p>
                  <div className="mt-3 max-h-52 space-y-2 overflow-auto pr-2">
                    {filterTasks.map((task) => (
                      <label
                        key={task}
                        className="flex cursor-pointer items-center gap-3 text-body-md text-text-primary"
                      >
                        <input
                          type="checkbox"
                          checked={selectedTasks.includes(task)}
                          onChange={() => toggleTaskFilter(task)}
                          className="sr-only"
                        />
                        <span
                          className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[4px] border transition-colors ${
                            selectedTasks.includes(task)
                              ? 'border-accent-teal bg-accent-teal'
                              : 'border-[#cfcfcf] bg-bg-white'
                          }`}
                        >
                          {selectedTasks.includes(task) && (
                            <svg width="11" height="8" viewBox="0 0 11 8" fill="none">
                              <path
                                d="M1 4L4 7L10 1"
                                stroke="white"
                                strokeWidth="1.5"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            </svg>
                          )}
                        </span>
                        <span className="leading-6">{task}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-6 flex items-center justify-between border-t border-border-default pt-5">
                <button
                  type="button"
                  onClick={clearFilters}
                  className="text-body-md font-medium text-text-primary transition hover:text-text-secondary"
                >
                  Clear All
                </button>
                <button
                  type="button"
                  onClick={handleApplyFilters}
                  className="rounded-md bg-reinvent-gradient px-6 py-2 text-body-md font-medium text-text-inverse"
                >
                  Apply
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="overflow-x-auto scrollbar-thin pb-4">
          <div className="min-w-[980px] align-top">
            <div className="overflow-hidden rounded-t-xl border border-border-default border-b-0 bg-bg-white">
              <table className="w-full table-auto border-collapse">
                <colgroup>
                  <col className="min-w-[180px]" />
                  <col className="min-w-[220px]" />
                  <col className="min-w-[260px]" />
                  <col className="min-w-[150px]" />
                  <col className="min-w-[120px]" />
                  <col className="min-w-[60px]" />
                </colgroup>
                <thead>
                  <tr className="border-b border-border-default bg-bg-white text-left">
                    <th className="px-4 py-3 text-xs font-normal tracking-wide text-text-secondary">
                      <button
                        type="button"
                        onClick={() => handleSort('client')}
                        className="inline-flex items-center gap-1 transition hover:text-text-primary"
                      >
                        Client
                        {sortField === 'client' ? (
                          sortDirection === 'asc' ? (
                            <LuArrowUp size={13} />
                          ) : (
                            <LuArrowDown size={13} />
                          )
                        ) : (
                          <LuArrowUpDown size={13} />
                        )}
                      </button>
                    </th>
                    <th className="px-4 py-3 text-xs font-normal tracking-wide text-text-secondary">
                      <button
                        type="button"
                        onClick={() => handleSort('projectTitle')}
                        className="inline-flex items-center gap-1 transition hover:text-text-primary"
                      >
                        Project
                        {sortField === 'projectTitle' ? (
                          sortDirection === 'asc' ? (
                            <LuArrowUp size={13} />
                          ) : (
                            <LuArrowDown size={13} />
                          )
                        ) : (
                          <LuArrowUpDown size={13} />
                        )}
                      </button>
                    </th>
                    <th className="px-4 py-3 text-xs font-normal tracking-wide text-text-secondary">
                      <button
                        type="button"
                        onClick={() => handleSort('stepTask')}
                        className="inline-flex items-center gap-1 transition hover:text-text-primary"
                      >
                        Step
                        {sortField === 'stepTask' ? (
                          sortDirection === 'asc' ? (
                            <LuArrowUp size={13} />
                          ) : (
                            <LuArrowDown size={13} />
                          )
                        ) : (
                          <LuArrowUpDown size={13} />
                        )}
                      </button>
                    </th>
                    <th className="px-4 py-3 text-xs font-normal tracking-wide text-text-secondary">
                      <button
                        type="button"
                        onClick={() => handleSort('taskType')}
                        className="inline-flex items-center gap-1 transition hover:text-text-primary"
                      >
                        Task
                        {sortField === 'taskType' ? (
                          sortDirection === 'asc' ? (
                            <LuArrowUp size={13} />
                          ) : (
                            <LuArrowDown size={13} />
                          )
                        ) : (
                          <LuArrowUpDown size={13} />
                        )}
                      </button>
                    </th>
                    <th className="px-4 py-3 text-xs font-normal tracking-wide text-text-secondary">
                      Status
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-normal tracking-wide text-text-secondary">
                      &nbsp;
                    </th>
                  </tr>
                </thead>
              </table>
            </div>

            <div className="overflow-hidden rounded-b-xl border border-border-default border-t-0 bg-bg-white">
            {/* ── Loading state ── */}
            {isLoading && (
              <div className="flex flex-col items-center justify-center py-20">
                <EllipseLoader />
              </div>
            )}

            {/* ── Error state ── */}
            {!isLoading && loadError && (
              <div className="flex flex-col items-center justify-center py-20 text-center">
                <svg
                  width="48"
                  height="48"
                  viewBox="0 0 48 48"
                  fill="none"
                  className="mb-4 text-text-secondary"
                >
                  <path
                    d="M24 4L44 40H4L24 4Z"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinejoin="round"
                    fill="none"
                  />
                  <line x1="24" y1="18" x2="24" y2="28" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                  <circle cx="24" cy="33" r="1.5" fill="currentColor" />
                </svg>
                <p className="text-[15px] font-semibold text-text-primary">Error</p>
                <p className="mt-1 text-sm text-text-secondary">Unable to load tasks. Please try again.</p>
                <button
                  type="button"
                  onClick={() => setRetryCount((c) => c + 1)}
                  className="mt-4 rounded-md border border-border-default bg-bg-white px-5 py-2 text-sm font-medium text-text-primary transition hover:bg-bg-muted"
                >
                  Retry
                </button>
              </div>
            )}

            {/* ── Empty state ── */}
            {!isLoading && !loadError && filteredItems.length === 0 && (
              <div className="flex flex-col items-center justify-center py-20 text-center">
                {debouncedQuery.length > 0 || searchQuery.trim().length > 0 ? (
                  <>
                   <img
                            src={noActivityLogIcon}
                            alt="No tasks"
                            width={80}
                            height={80}
                            className="mb-6 mx-auto"
                          />
                    <p className="text-[15px] font-semibold text-text-primary">No results found!</p>
                    <p className="mt-1 text-sm text-text-secondary">
                      We couldn&apos;t find any results for &apos;{debouncedQuery || searchQuery.trim()}&apos;
                    </p>
                  </>
                ) : (
                  <p className="text-sm text-text-secondary">No tasks pending</p>
                )}
              </div>
            )}

            {/* ── Data table ── */}
            {!isLoading && !loadError && filteredItems.length > 0 && (
            <table className="w-full table-auto border-collapse">
              <colgroup>
                <col className="min-w-[180px]" />
                <col className="min-w-[220px]" />
                <col className="min-w-[260px]" />
                <col className="min-w-[150px]" />
                <col className="min-w-[120px]" />
                <col className="min-w-[60px]" />
              </colgroup>
              <tbody className="bg-bg-white">
                {!isLoading &&
                  !loadError &&
                  filteredItems.map((item) => (
                    <tr
                      key={item.task_id}
                      className="group border-b border-border-default last:border-b-0"
                    >
                      {/** Status can be updated per row when user clicks Mark as Completed */}
                      {(() => {
                        const effectiveStatus = statusById[item.task_id] ?? item.status;

                        return (
                          <>
                            <td className="px-4 py-3 text-sm font-normal text-text-primary">
                              {item.client}
                            </td>
                            <td className="px-4 py-3 text-sm text-text-secondary whitespace-normal break-words">
                              {item.projectTitle}
                            </td>
                            <td className="px-4 py-3 text-sm text-text-secondary whitespace-normal break-words">
                              {item.stepTask}
                            </td>
                            <td className="px-4 py-3 text-sm text-text-primary">
                              <span className="inline-flex items-center gap-2">
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${taskTypeDotColor[item.taskType]}`}
                                />
                                {item.taskType}
                              </span>
                            </td>
                            <td className="py-3">
                              {effectiveStatus === 'Mark as Completed' ? (
                                <button
                                  type="button"
                                  onClick={() => toggleRowStatus(item.task_id, item.projectTitle, 'completed')}
                                  className={markAsCompletedButtonClassName}
                                >
                                  Mark as Completed
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => toggleRowStatus(item.task_id, item.projectTitle, 'pending')}
                                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition hover:opacity-85 ${statusClassName[effectiveStatus]}`}
                                >
                                  {effectiveStatus}
                                  <LuUndo2 size={12} />
                                </button>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center justify-end gap-2 text-text-secondary">
                                <button
                                  type="button"
                                  aria-label={`Open ${item.projectTitle}`}
                                  onClick={() => openTaskInPlayground(item)}
                                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-reinvent-gradient text-text-inverse opacity-0 transition hover:bg-bg-muted group-hover:opacity-100 focus-visible:opacity-100"
                                >
                                  <LuArrowRight size={14} />
                                </button>
                              </div>
                            </td>
                          </>
                        );
                      })()}
                    </tr>
                  ))}
                {!isLoading && !loadError && filteredItems.length === 0 && (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-12 text-center text-body-md text-text-secondary"
                    >
                      {debouncedQuery.length > 0 || searchQuery.trim().length > 0
                        ? 'No matching tasks found'
                        : 'No tasks pending'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
             )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 py-2">
          <div className="flex flex-wrap items-center gap-4 text-body-md text-text-secondary">
            <p>
              Showing {displayStart}-{displayEnd} of {apiTotal} results
            </p>
            <label className="inline-flex items-center gap-2">
              <span>Results per page</span>
              <select
                aria-label="Results per page"
                value={resultsPerPage}
                onChange={(event) => setResultsPerPage(Number(event.target.value))}
                className="h-9 rounded-lg border border-border-default bg-bg-white px-3 text-body-md text-text-primary outline-none"
              >
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={50}>50</option>
              </select>
            </label>
          </div>

          <div className="inline-flex items-center gap-2">
            <button
              type="button"
              aria-label="Previous page"
              disabled={currentPage === 1}
              onClick={() => onPageChange(Math.max(1, currentPage - 1))}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-border-default bg-bg-white text-text-secondary transition hover:bg-bg-muted disabled:cursor-not-allowed disabled:opacity-40"
            >
              <LuChevronLeft size={16} />
            </button>

            {pageWindow.map((page) => (
              <button
                key={page}
                type="button"
                aria-label={`Page ${page}`}
                aria-current={currentPage === page ? 'page' : undefined}
                onClick={() => onPageChange(page)}
                className={`inline-flex h-10 w-10 items-center justify-center rounded-lg border transition ${
                  currentPage === page
                    ? mode === 'dark'
                      ? 'border-white bg-white text-black'
                      : 'border-[#020202] bg-[#020202] text-text-inverse'
                    : 'border-border-default bg-bg-white text-text-secondary hover:bg-bg-muted'
                }`}
              >
                {page}
              </button>
            ))}

            <button
              type="button"
              aria-label="Next page"
              disabled={currentPage === totalPages || apiTotal === 0}
              onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-border-default bg-bg-white text-text-secondary transition hover:bg-bg-muted disabled:cursor-not-allowed disabled:opacity-40"
            >
              <LuChevronRight size={16} />
            </button>
          </div>
        </div>
      </>
      )}
        <footer className="pt-6 text-right text-body-md text-text-secondary">
          <p>© 2026 Accenture. All rights reserved.</p>
        </footer>
      </div>

      {/* Toast Notification */}
      {toastMessage?.visible && (
        <Toast title={toastMessage.title} variant="success" onClose={() => setToastMessage(null)} />
      )}
    </section>
  );
}