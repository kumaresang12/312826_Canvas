/**
 * Dashboard overview types and helpers.
 * Key tasks preview uses GET /v1/worklist/tasks in `MarketplaceDashboard`.
 * Project lists use GET /v1/projects/; marketplace tiles use GET /v1/marketplace/get-marketplace-agents.
 */

export interface DashboardWelcomeBanner {
  snapshotLine: string;
  supportingText?: string;
}

export interface MarketplaceStat {
  value: string;
  label: string;
  subLabel?: string;
}

export interface DashboardListRow {
  id: string;
  /** Bold, left of | — primary chat session `title` when present, else `project_name`. */
  title: string;
  /** Regular, right of | — `project_name` when a chat `title` exists, else `client` or `—`. */
  subtitle: string;
  description: string;
}

export interface KeyTaskRow {
  id: string;
  taskName: string;
  client: string;
}

export type SummaryStatIconKey = 'projects' | 'tasks' | 'favorites' | 'opportunities';

export interface DashboardSummaryStat {
  iconKey: SummaryStatIconKey;
  label: string;
}

export interface DashboardOverviewSection<T> {
  title: string;
  viewAllHref: string;
  items: T;
}

export interface DashboardSummaryCounts {
  opportunities: number;
  projects: number;
  tasks: number;
  favorites: number;
}

export interface DashboardOverviewData {
  pageTitle: string;
  pageSubtitle: string;
  welcome: DashboardWelcomeBanner;
  summaryStats: DashboardSummaryStat[];
  marketplace: {
    title: string;
    viewAllHref: string;
    stats: MarketplaceStat[];
  };
  activeOpportunities: DashboardOverviewSection<DashboardListRow[]>;
  preOpportunities: DashboardOverviewSection<DashboardListRow[]>;
  activeProjects: DashboardOverviewSection<DashboardListRow[]>;
  keyTasks: {
    title: string;
    viewAllHref: string;
    items: KeyTaskRow[];
  };
  favorites: {
    title: string;
    viewAllHref: string;
  };
}

export const DASHBOARD_PAGE_TITLE = 'Dashboard Overview';
export const DASHBOARD_PAGE_SUBTITLE = 'Your personalized workspace at a glance';
export const DASHBOARD_WELCOME_SNAPSHOT_LINE = "Here's your real-time workspace snapshot.";

export const DASHBOARD_SUMMARY_STATS: DashboardSummaryStat[] = [
  { iconKey: 'opportunities', label: 'Active Opportunities' },
  { iconKey: 'projects', label: 'Active Projects' },
  { iconKey: 'tasks', label: 'Key Tasks' },
  { iconKey: 'favorites', label: 'Favorites' },
];

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

function asRecord(agent: unknown): Record<string, unknown> | null {
  if (!agent || typeof agent !== 'object') return null;
  return agent as Record<string, unknown>;
}

/** Department / industry from marketplace agent payloads (camelCase or snake_case). */
function getDepartmentFromMarketplaceAgent(agent: unknown): string | null {
  const a = asRecord(agent);
  if (!a) return null;
  const candidates = [a.department, a.Department, a.industry, a.Industry];
  for (const c of candidates) {
    if (typeof c === 'string') {
      const t = c.trim();
      if (t) return t;
    }
  }
  return null;
}

/** Parse last-updated time for “new in last 30 days” counts. */
function getUpdatedTimestampFromMarketplaceAgent(agent: unknown): number | null {
  const a = asRecord(agent);
  if (!a) return null;
  const keys = [
    'updated_at',
    'updatedAt',
    'last_updated',
    'lastUpdated',
    'entity_updated_at',
    'entityUpdatedAt',
    'modified_at',
    'modifiedAt',
    'updated_date',
    'updatedDate',
    'last_modified',
    'lastModified',
    'last_accessed',
    'lastAccessed',
  ];
  for (const key of keys) {
    const v = a[key];
    if (typeof v === 'string' && v.trim()) {
      const parsed = Date.parse(v);
      if (!Number.isNaN(parsed)) return parsed;
    }
    if (typeof v === 'number' && Number.isFinite(v)) {
      return v < 1e12 ? v * 1000 : v;
    }
  }
  return null;
}

export type BuildMarketplaceDashboardStatsOptions = {
  /** First load before any cached rows — show em dashes for live metrics. */
  loading?: boolean;
};

/**
 * Derive dashboard marketplace tiles from GET /v1/marketplace/get-marketplace-agents `result` array.
 */
export function buildMarketplaceDashboardStatsFromAgents(
  agents: readonly unknown[],
  options?: BuildMarketplaceDashboardStatsOptions,
): MarketplaceStat[] {
  if (options?.loading) {
    return [
      { value: '—', label: 'AI Agents' },
      { value: '—', label: 'Industries' },
      { value: '—', label: 'New Agents', subLabel: 'In Last 30 Days' },
    ];
  }

  const list = Array.isArray(agents) ? agents : [];
  const total = list.length;
  const departments = new Set<string>();
  const cutoff = Date.now() - THIRTY_DAYS_MS;
  let newInLast30Days = 0;

  for (const raw of list) {
    const dept = getDepartmentFromMarketplaceAgent(raw);
    if (dept) departments.add(dept);

    const ts = getUpdatedTimestampFromMarketplaceAgent(raw);
    if (ts !== null && ts >= cutoff) {
      newInLast30Days += 1;
    }
  }

  return [
    { value: String(total), label: 'AI Agents' },
    { value: String(departments.size), label: 'Industries' },
    {
      value: String(newInLast30Days),
      label: 'New Agents',
      subLabel: 'In Last 30 Days',
    },
  ];
}

/** Task cards shown in the Key Tasks panel (fits ~three rows in the dashboard tile). */
export const DASHBOARD_KEY_TASKS_PREVIEW_LIMIT = 3;

/**
 * How many tasks to request before sorting by `assigned_at` client-side.
 * If the API adds server-side sort, this can be lowered to `PREVIEW_LIMIT`.
 */
export const DASHBOARD_KEY_TASKS_FETCH_LIMIT = 100;

/** Subset of `WorklistTaskItem` used for the dashboard preview (no session-api import here). */
export interface WorklistTaskForDashboardPreview {
  task_id: string;
  task_type: string;
  step_name: string;
  client_name: string;
  assigned_at: string;
}

export function formatKeyTaskRowTitle(taskType: string, stepName: string): string {
  const t = (taskType ?? '').trim();
  const s = (stepName ?? '').trim();
  if (t && s) return `${t} | ${s}`;
  return t || s || '—';
}

function assignedAtMs(iso: string): number {
  const p = Date.parse(iso ?? '');
  return Number.isNaN(p) ? 0 : p;
}

export function sortTasksByAssignedAtDesc(
  tasks: WorklistTaskForDashboardPreview[],
): WorklistTaskForDashboardPreview[] {
  return [...tasks].sort((a, b) => assignedAtMs(b.assigned_at) - assignedAtMs(a.assigned_at));
}

export function worklistTasksToKeyTaskPreviewRows(
  tasks: WorklistTaskForDashboardPreview[],
  limit: number,
): KeyTaskRow[] {
  return sortTasksByAssignedAtDesc(tasks)
    .slice(0, Math.max(0, limit))
    .map((task) => ({
      id: task.task_id,
      taskName: formatKeyTaskRowTitle(task.task_type, task.step_name),
      client: (task.client_name ?? '').trim() || '—',
    }));
}

export function countForSummaryStat(iconKey: SummaryStatIconKey, counts: DashboardSummaryCounts): number {
  switch (iconKey) {
    case 'projects':
      return counts.projects;
    case 'tasks':
      return counts.tasks;
    case 'favorites':
      return counts.favorites;
    case 'opportunities':
      return counts.opportunities;
    default:
      return 0;
  }
}
