import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { EllipseLoader } from '@reinvention-ai/canvas-core';
import { IoAlertCircleOutline, IoBookmarkOutline } from 'react-icons/io5';
import { Link, useLocation } from 'react-router-dom';

import {
  fetchFavorites,
  fetchListProjects,
  PROJECT_TYPE_OPPORTUNITY,
  PROJECT_TYPE_PRE_OPPORTUNITY,
  useGetMarketplaceAgents,
  useListWorklistTasks,
  type FavoriteResponse,
  type ListProjectItem,
  type ListProjectItemWithMetadata,
} from '../../api/session-api';
import { useAuth } from '../../auth/hooks/useAuth';
import { useOpenFavoriteNavigation } from '../../hooks/useOpenFavoriteNavigation';
import FolderOpenIcon from '../../icons/folder-green.svg';
import AppTooltip from '../AppTooltip';
import {
  useMarketplaceAgentsStore,
  type MarketplaceAgentRecord,
} from '../../stores/marketplaceAgentsStore';

import {
  buildMarketplaceDashboardStatsFromAgents,
  countForSummaryStat,
  DASHBOARD_KEY_TASKS_FETCH_LIMIT,
  DASHBOARD_SUMMARY_STATS,
  worklistTasksToKeyTaskPreviewRows,
  type DashboardListRow,
  type DashboardOverviewData,
  type KeyTaskRow,
  type SummaryStatIconKey,
} from './dashboardOverview';

function translateMarketplaceStatLabel(label: string, t: (key: string) => string): string {
  switch (label) {
    case 'AI Agents':
      return t('overview?.marketplaceStats?.aiAgents');
    case 'Industries':
      return t('overview?.marketplaceStats?.industries');
    case 'New Agents':
      return t('overview?.marketplaceStats?.newAgents');
    case 'In Last 30 Days':
      return t('overview?.marketplaceStats?.inLast30Days');
    default:
      return label;
  }
}

function translateSummaryStatLabel(iconKey: SummaryStatIconKey, t: (key: string) => string): string {
  const keyMap: Record<SummaryStatIconKey, string> = {
    opportunities: 'activeOpportunities',
    projects: 'activeProjects',
    tasks: 'keyTasks',
    favorites: 'favorites',
  };
  return t(`overview?.stats?.${keyMap[iconKey]}`);
}

function normalizeTaskStatus(task: { task_status?: string; status?: string }): string {
  return String(task.task_status ?? task.status ?? '')
    .trim()
    .toLowerCase()
    .replace(' ', '_');
}

function nonEmpty(s: string | null | undefined): string | undefined {
  const t = typeof s === 'string' ? s.trim() : '';
  return t.length > 0 ? t : undefined;
}

/** One row in the Favorites list — rendered as `Label:` (muted) + `primary | secondary` like project rows. */
type FavoriteListRow = {
  id: string;
  /** e.g. "Project:", "Chat:", "Agent:", "Tool:" */
  label: string;
  primary: string;
  /** Shown after " | " when set */
  secondary?: string;
};

function favoriteResponseToListRow(
  fav: FavoriteResponse,
  projectById: Map<string, ListProjectItem>,
  t: (key: string, options?: Record<string, unknown>) => string,
): FavoriteListRow {
  const pid = fav.project_id ?? '';
  const proj = pid ? projectById.get(pid) : undefined;

  const apiProjectName = nonEmpty(fav.project_name);
  const apiTitle = nonEmpty(fav.title);
  const apiClient = nonEmpty(fav.client_name);
  const apiAgent = nonEmpty(fav.agent_name);
  const apiTool = nonEmpty(fav.tool_name);
  const ratingPrice = [nonEmpty(fav.rating), nonEmpty(fav.price)].filter(Boolean).join(' · ');

  const id = String(
    fav.id ??
      `${fav.entity_type}-${pid}-${fav.chat_session_id ?? ''}-${fav.agent_id ?? ''}-${fav.tool_id ?? ''}`,
  );

  if (fav.entity_type === 'project') {
    const primary =
      apiProjectName ||
      apiTitle ||
      proj?.project_name?.trim() ||
      (pid ? t('overview?.favoriteLabels?.projectFallback', { id: pid.slice(0, 8) }) : '—');
    const secondary =
      apiClient || nonEmpty(proj?.client) || undefined;
    return { id, label: t('overview?.favoriteLabels?.project'), primary, secondary };
  }

  if (fav.entity_type === 'chat_session') {
    const primary = apiTitle || apiProjectName || (fav.chat_session_id ? String(fav.chat_session_id) : '—');
    const secondary = apiClient || undefined;
    return { id, label: t('overview?.favoriteLabels?.chat'), primary, secondary };
  }

  if (fav.entity_type === 'agent') {
    const primary = apiAgent || apiTitle || apiProjectName || '—';
    const secondary = apiClient || ratingPrice || undefined;
    return { id, label: t('overview?.favoriteLabels?.agent'), primary, secondary };
  }

  if (fav.entity_type === 'tool') {
    const primary = apiTool || apiTitle || apiProjectName || '—';
    const secondary = apiClient || ratingPrice || undefined;
    return { id, label: t('overview?.favoriteLabels?.tool'), primary, secondary };
  }

  const primary = apiTitle || apiProjectName || String(fav.entity_type);
  return { id, label: t('overview?.favoriteLabels?.favorite'), primary, secondary: apiClient };
}

/** Same as `/home` + child paths — string literals avoid importing `routes.tsx` (circular: routes → Dashboard → this file). */
const PROJECTS_VIEW_ALL_HREF = '/home/projects';
/** Project overview in app shell (`routes.tsx`: `projects/:projectId`). */
const projectDetailHref = (projectId: string) => `/home/projects/${encodeURIComponent(projectId)}`;
const FAVORITES_VIEW_ALL_HREF = '/home/favorites';
const WORKLIST_VIEW_ALL_HREF = '/home/worklist';
const MARKETPLACE_VIEW_ALL_HREF = '/home/marketplace';

/**
 * Project list scroll region: ~5 row cards (incl. 2-line description + `gap-3`) then internal scroll.
 * Was unbounded (`flex` only) so the whole page grew and no column scrollbar appeared.
 */
const DASHBOARD_PROJECT_LIST_SCROLL_CLASS =
  'dashboard-hover-scroll-area min-h-0 max-h-dashboard-project-list overflow-y-auto overflow-x-hidden flex flex-col gap-3';
const DASHBOARD_SECTION_HEADER_WRAP_CLASS = 'shrink-0 px-5 pt-5 md:px-6';
const DASHBOARD_SECTION_LIST_WRAP_CLASS = 'dashboard-section-list-wrap min-h-0 pl-5 pr-6 pb-5 md:pl-6 md:pr-6';
const DASHBOARD_STACKED_PROJECT_SECTION_CLASS =
  'dashboard-hover-scroll-card flex min-h-[240px] w-full min-w-0 flex-col rounded-lg border border-border-light bg-bg-white shadow-sm dark:bg-bg-panel';
const DASHBOARD_SINGLE_PROJECT_SECTION_CLASS =
  'dashboard-hover-scroll-card flex min-h-[240px] w-full min-w-0 flex-col rounded-lg border border-border-light bg-bg-white shadow-sm dark:bg-bg-panel';
const DASHBOARD_LIST_GAP_PX = 12;
const DASHBOARD_PROJECT_ROW_HEIGHT_PX = 82;
const DASHBOARD_COMPACT_ROW_HEIGHT_PX = 74;
const DASHBOARD_VISIBLE_COUNTS = {
  activeOpportunities: 7,
  activeProjects: 7,
  keyTasks: 5,
  preOpportunities: 5,
  favorites: 5,
} as const;

function buildScrollAreaStyle(rowHeight: number, rowCount: number): CSSProperties {
  return {
    maxHeight: `${rowHeight * rowCount + DASHBOARD_LIST_GAP_PX * Math.max(0, rowCount - 1)}px`,
  };
}

const ACTIVE_OPPORTUNITIES_SCROLL_STYLE = buildScrollAreaStyle(
  DASHBOARD_PROJECT_ROW_HEIGHT_PX,
  DASHBOARD_VISIBLE_COUNTS.activeOpportunities,
);
const PRE_OPPORTUNITIES_SCROLL_STYLE = buildScrollAreaStyle(
  DASHBOARD_PROJECT_ROW_HEIGHT_PX,
  DASHBOARD_VISIBLE_COUNTS.preOpportunities,
);
const ACTIVE_PROJECTS_SCROLL_STYLE = buildScrollAreaStyle(
  DASHBOARD_PROJECT_ROW_HEIGHT_PX,
  DASHBOARD_VISIBLE_COUNTS.activeProjects,
);
const KEY_TASKS_SCROLL_STYLE = buildScrollAreaStyle(
  DASHBOARD_COMPACT_ROW_HEIGHT_PX,
  DASHBOARD_VISIBLE_COUNTS.keyTasks,
);
const FAVORITES_SCROLL_STYLE = buildScrollAreaStyle(
  DASHBOARD_COMPACT_ROW_HEIGHT_PX,
  DASHBOARD_VISIBLE_COUNTS.favorites,
);

/** App dashboard routes (see `routes.tsx`: `/home/dashboard` and `/dashboard`). */
function isDashboardPathname(pathname: string): boolean {
  return pathname === '/home/dashboard' || pathname === '/dashboard';
}

function listProjectToDashboardRow(item: ListProjectItem, t: (key: string) => string): DashboardListRow {
  const description =
    item.description?.trim() ||
    item.purpose?.trim() ||
    item.services_in_scope?.trim() ||
    '';
  const projectName = item.project_name?.trim() || t('overview?.untitledProject');
  const client = item.client?.trim() || '';

  const title = projectName;
  const subtitle = client || t('overview?.emptyDash');

  return {
    id: item.project_id,
    title,
    subtitle,
    description,
  };
}

function isOpportunityProject(p: ListProjectItem): boolean {
  return (p.project_type?.trim() ?? '') === PROJECT_TYPE_OPPORTUNITY;
}

function isPreOpportunityProject(p: ListProjectItem): boolean {
  return (p.project_type?.trim() ?? '') === PROJECT_TYPE_PRE_OPPORTUNITY;
}

const GridIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 17 17"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.3"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <path d="M5.15995 0.650391H1.98621C1.51846 0.650391 1.28458 0.650391 1.10593 0.741219C0.948774 0.821113 0.821006 0.948597 0.740933 1.1054C0.649902 1.28366 0.649902 1.51701 0.649902 1.98372V5.15039C0.649902 5.6171 0.649902 5.85046 0.740933 6.02872C0.821006 6.18552 0.948774 6.313 1.10593 6.3929C1.28458 6.48372 1.51846 6.48372 1.98621 6.48372H5.15995C5.6277 6.48372 5.86158 6.48372 6.04023 6.3929C6.19738 6.313 6.32515 6.18552 6.40523 6.02872C6.49626 5.85046 6.49626 5.6171 6.49626 5.15039V1.98372C6.49626 1.51701 6.49626 1.28366 6.40523 1.1054C6.32515 0.948597 6.19738 0.821113 6.04023 0.741219C5.86158 0.650391 5.6277 0.650391 5.15995 0.650391Z" />
    <path d="M14.3471 0.650391H11.1733C10.7056 0.650391 10.4717 0.650391 10.2931 0.741219C10.1359 0.821113 10.0081 0.948597 9.92806 1.1054C9.83703 1.28366 9.83703 1.51701 9.83703 1.98372V5.15039C9.83703 5.6171 9.83703 5.85046 9.92806 6.02872C10.0081 6.18552 10.1359 6.313 10.2931 6.3929C10.4717 6.48372 10.7056 6.48372 11.1733 6.48372H14.3471C14.8148 6.48372 15.0487 6.48372 15.2274 6.3929C15.3845 6.313 15.5123 6.18552 15.5924 6.02872C15.6834 5.85046 15.6834 5.6171 15.6834 5.15039V1.98372C15.6834 1.51701 15.6834 1.28366 15.5924 1.1054C15.5123 0.948597 15.3845 0.821113 15.2274 0.741219C15.0487 0.650391 14.8148 0.650391 14.3471 0.650391Z" />
    <path d="M14.3471 9.81706H11.1733C10.7056 9.81706 10.4717 9.81706 10.2931 9.90789C10.1359 9.98778 10.0081 10.1153 9.92806 10.2721C9.83703 10.4503 9.83703 10.6837 9.83703 11.1504V14.3171C9.83703 14.7838 9.83703 15.0171 9.92806 15.1954C10.0081 15.3522 10.1359 15.4797 10.2931 15.5596C10.4717 15.6504 10.7056 15.6504 11.1733 15.6504H14.3471C14.8148 15.6504 15.0487 15.6504 15.2274 15.5596C15.3845 15.4797 15.5123 15.3522 15.5924 15.1954C15.6834 15.0171 15.6834 14.7838 15.6834 14.3171V11.1504C15.6834 10.6837 15.6834 10.4503 15.5924 10.2721C15.5123 10.1153 15.3845 9.98778 15.2274 9.90789C15.0487 9.81706 14.8148 9.81706 14.3471 9.81706Z" />
    <path d="M5.15995 9.81706H1.98621C1.51846 9.81706 1.28458 9.81706 1.10593 9.90789C0.948774 9.98778 0.821006 10.1153 0.740933 10.2721C0.649902 10.4503 0.649902 10.6837 0.649902 11.1504V14.3171C0.649902 14.7838 0.649902 15.0171 0.740933 15.1954C0.821006 15.3522 0.948774 15.4797 1.10593 15.5596C1.28458 15.6504 1.51846 15.6504 1.98621 15.6504H5.15995C5.6277 15.6504 5.86158 15.6504 6.04023 15.5596C6.19738 15.4797 6.32515 15.3522 6.40523 15.1954C6.49626 15.0171 6.49626 14.7838 6.49626 14.3171V11.1504C6.49626 10.6837 6.49626 10.4503 6.40523 10.2721C6.32515 10.1153 6.19738 9.98778 6.04023 9.90789C5.86158 9.81706 5.6277 9.81706 5.15995 9.81706Z" />
  </svg>
);

/** Same asset as Projects page project cards (`folder-green.svg`) — section headers & summary only. */
function ProjectsFolderIcon({ className }: { className?: string }) {
  return (
    <img
      src={FolderOpenIcon}
      alt=""
      aria-hidden
      className={className ?? 'h-5 w-5 shrink-0'}
    />
  );
}

/** Open-folder stroke icon (matches `folder-green.svg` path); neutral color for list rows, not the teal header asset. */
function ListRowOpenFolderIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      className={className ?? 'h-5 w-5 shrink-0'}
      aria-hidden
    >
      <path
        d="M4.99935 11.6667L6.24935 9.25002C6.38524 8.98014 6.59195 8.75227 6.84736 8.59081C7.10276 8.42934 7.39726 8.34035 7.69935 8.33335H16.666M16.666 8.33335C16.9206 8.33291 17.172 8.3908 17.4007 8.50259C17.6295 8.61438 17.8296 8.77709 17.9857 8.97824C18.1418 9.17939 18.2497 9.41363 18.3012 9.66298C18.3527 9.91233 18.3463 10.1702 18.2827 10.4167L16.9993 15.4167C16.9065 15.7763 16.6962 16.0946 16.4018 16.3211C16.1074 16.5476 15.7458 16.6692 15.3743 16.6667H3.33268C2.89065 16.6667 2.46673 16.4911 2.15417 16.1785C1.84161 15.866 1.66602 15.442 1.66602 15V4.16669C1.66602 3.72466 1.84161 3.30073 2.15417 2.98817C2.46673 2.67561 2.89065 2.50002 3.33268 2.50002H6.58268C6.86142 2.49729 7.13639 2.56451 7.38243 2.69554C7.62847 2.82656 7.83771 3.01721 7.99102 3.25002L8.66601 4.25002C8.81777 4.48046 9.02437 4.66962 9.26727 4.80052C9.51016 4.93142 9.78176 4.99997 10.0577 5.00002H14.9993C15.4414 5.00002 15.8653 5.17561 16.1779 5.48817C16.4904 5.80073 16.666 6.22466 16.666 6.66669V8.33335Z"
        stroke="currentColor"
        strokeWidth="1.66667"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Dashboard list row leading tile: 36×36 — uses semantic bg so dark mode matches app tokens. */
function DashboardListRowIconTile() {
  return (
    <div
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-bg-panel text-icon-default dark:bg-bg-elevated"
      aria-hidden
    >
      <ListRowOpenFolderIcon />
    </div>
  );
}

function SummaryMetricIcon({ iconKey, className }: { iconKey: SummaryStatIconKey; className?: string }) {
  const cn = className ?? 'h-5 w-6';
  switch (iconKey) {
    case 'projects':
      return <ProjectsFolderIcon className={`${cn} shrink-0`} />;
    case 'tasks':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={cn} aria-hidden stroke="currentColor" strokeWidth="1.5">
          <path
            d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M9 5a2 2 0 012-2h2a2 2 0 012 2v0a2 2 0 01-2 2h-2a2 2 0 01-2-2v0z"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d="M9 12l2 2 4-4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'favorites':
      return <IoBookmarkOutline className={cn} aria-hidden />;
    case 'opportunities':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={cn} aria-hidden stroke="currentColor" strokeWidth="1.5">
          <path d="M4 14.5L9.5 9l4 4L20 6.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M16 6.5h3.5V10" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    default:
      return null;
  }
}

/** Single-line ellipsis; custom AppTooltip only when text is actually clipped. */
function TruncatedWithTooltip({ text, className }: { text: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [isTruncated, setIsTruncated] = useState(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const isOverflowingX = el.scrollWidth > el.clientWidth + 1;
      const isOverflowingY = el.scrollHeight > el.clientHeight + 1;
      setIsTruncated(isOverflowingX || isOverflowingY);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [text]);

  return (
    <AppTooltip
      content={text}
      multiline
      disabled={!isTruncated}
      wrapperClassName="block min-w-0 max-w-full"
    >
      <span ref={ref} className={className}>
        {text}
      </span>
    </AppTooltip>
  );
}

function DashboardHoverScrollableList({
  children,
  wrapperClassName,
  areaClassName,
  areaStyle,
}: {
  children: React.ReactNode;
  wrapperClassName: string;
  areaClassName: string;
  areaStyle?: CSSProperties;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [isOverflowing, setIsOverflowing] = useState(false);
  const [showTopFade, setShowTopFade] = useState(false);
  const [showBottomFade, setShowBottomFade] = useState(false);

  const updateScrollFades = useCallback(() => {
    const el = ref.current;
    if (!el) {
      setIsOverflowing(false);
      setShowTopFade(false);
      setShowBottomFade(false);
      return;
    }

    const { scrollTop, scrollHeight, clientHeight } = el;
    const maxScrollTop = Math.max(0, scrollHeight - clientHeight);
    const epsilon = 1;
    const overflowing = maxScrollTop > epsilon;

    setIsOverflowing(overflowing);

    if (!overflowing) {
      setShowTopFade(false);
      setShowBottomFade(false);
      return;
    }

    setShowTopFade(scrollTop > epsilon);
    setShowBottomFade(maxScrollTop - scrollTop > epsilon);
  }, []);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;

    updateScrollFades();

    const handleScroll = () => {
      updateScrollFades();
    };

    el.addEventListener('scroll', handleScroll, { passive: true });

    const resizeObserver = new ResizeObserver(() => {
      updateScrollFades();
    });
    resizeObserver.observe(el);

    const contentElement = el.firstElementChild;
    if (contentElement instanceof HTMLElement) {
      resizeObserver.observe(contentElement);
    }

    return () => {
      el.removeEventListener('scroll', handleScroll);
      resizeObserver.disconnect();
    };
  }, [children, updateScrollFades]);

  return (
    <div
      className={`relative ${wrapperClassName}${isOverflowing ? ' dashboard-section-list-wrap--scrollable' : ''}`}
    >
      <div
        ref={ref}
        className={`${areaClassName}${isOverflowing ? ' dashboard-hover-scroll-area--scrollable' : ''}`}
        style={areaStyle}
      >
        {children}
      </div>
      {isOverflowing ? (
        <>
          <div
            aria-hidden
            className={`pointer-events-none absolute left-0 right-0 top-0 z-10 h-10 bg-gradient-to-b from-bg-white to-transparent transition-opacity duration-[var(--transition-base)] dark:from-bg-panel ${showTopFade ? 'opacity-100' : 'opacity-0'}`}
          />
          <div
            aria-hidden
            className={`pointer-events-none absolute left-0 right-0 bottom-0 z-10 h-10 bg-gradient-to-t from-bg-white to-transparent transition-opacity duration-[var(--transition-base)] dark:from-bg-panel ${showBottomFade ? 'opacity-100' : 'opacity-0'}`}
          />
        </>
      ) : null}
    </div>
  );
}

function ListRowCard({ row }: { row: DashboardListRow }) {
  const { t } = useTranslation('dashboard');
  return (
    <Link
      to={projectDetailHref(row.id)}
      className="flex shrink-0 gap-3 rounded-md border border-border-light bg-bg-white px-4 py-4 shadow-sm no-underline transition-colors hover:border-border-default hover:bg-bg-hover-light dark:bg-bg-panel dark:hover:bg-bg-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus min-w-0 text-left"
      style={{ height: `${DASHBOARD_PROJECT_ROW_HEIGHT_PX}px`, minHeight: `${DASHBOARD_PROJECT_ROW_HEIGHT_PX}px` }}
      aria-label={t('overview?.openProject', { title: row.title })}
    >
      <DashboardListRowIconTile />
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-baseline text-body-sm leading-snug tracking-tight">
          <div className="min-w-0 shrink overflow-hidden">
            <TruncatedWithTooltip
              text={row.title}
              className="block min-w-0 truncate font-medium text-body-md-large text-text-primary"
            />
          </div>
          <span
            className="shrink-0 px-2 font-normal text-text-secondary select-none"
            aria-hidden
          >
            |
          </span>
          <div className="min-w-0 shrink overflow-hidden">
            <TruncatedWithTooltip
              text={row.subtitle}
              className="block min-w-0 truncate font-normal text-body-md-large text-text-secondary"
            />
          </div>
        </div>
        <p className="mt-2 line-clamp-2 text-body-sm leading-relaxed text-text-secondary">{row.description}</p>
      </div>
    </Link>
  );
}

/**
 * Favorites row — design reference: muted `Project:` / `Tools:` label, bold navy value (image2).
 * Clicks use the same navigation as the full Favorites page (`useOpenFavoriteNavigation`).
 */
function FavoriteListRowCard({
  row,
  source,
  onOpen,
}: {
  row: FavoriteListRow;
  source: FavoriteResponse;
  onOpen: (item: FavoriteResponse) => void;
}) {
  const { t } = useTranslation('dashboard');
  const secondaryTrimmed = row.secondary?.trim() ?? '';
  const hasSecondary = secondaryTrimmed.length > 0;
  const label = `${row.label.replace(/:\s*$/, '')}: ${row.primary}${hasSecondary ? ` | ${secondaryTrimmed}` : ''}`;

  return (
    <div
      role="button"
      tabIndex={0}
      className="min-w-0 shrink-0 cursor-pointer rounded-md border border-border-light bg-bg-white px-4 py-4 text-left shadow-sm transition-colors hover:border-border-default hover:bg-bg-hover-light dark:bg-bg-panel dark:hover:bg-bg-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus"
      style={{ height: `${DASHBOARD_COMPACT_ROW_HEIGHT_PX}px`, minHeight: `${DASHBOARD_COMPACT_ROW_HEIGHT_PX}px` }}
      aria-label={t('overview?.openFavorite', { label })}
      onClick={() => onOpen(source)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen(source);
        }
      }}
    >
      <div className="flex min-w-0 items-baseline gap-1.5 leading-snug tracking-tight">
        <span className="shrink-0 text-body-md-large font-normal text-text-secondary">{row.label}</span>
        <div className="min-w-0 shrink overflow-hidden">
          <TruncatedWithTooltip
            text={row.primary}
            className="block min-w-0 truncate font-medium text-body-md-large text-text-primary"
          />
        </div>
        {hasSecondary ? (
          <>
            <span
              className="shrink-0 px-2 font-normal text-text-secondary select-none"
              aria-hidden
            >
              |
            </span>
            <div className="min-w-0 shrink overflow-hidden">
              <TruncatedWithTooltip
                text={secondaryTrimmed}
                className="block min-w-0 truncate font-normal text-body-md-large text-text-secondary"
              />
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}

function ViewAllLink({ href }: { href: string }) {
  const { t } = useTranslation('dashboard');
  const className =
    'inline-flex items-center gap-1 text-body-md-large font-medium shrink-0 hover:opacity-90 transition-opacity';
  const children = (
    <>
      <span className="text-text-primary">{t('overview?.viewAll')}</span>
      <span className="text-text-accent" aria-hidden>
        {'->'}
      </span>
    </>
  );
  if (href.startsWith('/')) {
    return (
      <Link to={href} className={className}>
        {children}
      </Link>
    );
  }
  return (
    <a href={href} className={className}>
      {children}
    </a>
  );
}

function SectionHeader({
  title,
  href,
  leadingIcon,
}: {
  title: string;
  href: string;
  leadingIcon?: React.ReactNode;
}) {
  return (
    <div className="shrink-0 border-b border-border-light pb-3 mb-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0 flex-wrap">
          {leadingIcon}
          <h3 className="font-medium text-text-primary text-h3 tracking-tight">{title}</h3>
        </div>
        <ViewAllLink href={href} />
      </div>
    </div>
  );
}

function MarketplaceCard({
  title,
  viewAllHref,
  stats,
  error,
  loading,
  className = '',
}: {
  title: string;
  viewAllHref: string;
  stats: { value: string; label: string; subLabel?: string }[];
  error?: string | null;
  loading?: boolean;
  className?: string;
}) {
  const { t } = useTranslation('dashboard');
  return (
    <div
      className={`flex min-h-0 min-w-0 flex-col rounded-lg border border-border-light bg-bg-white p-5 shadow-sm md:p-6 dark:bg-bg-panel ${className}`}
    >
      <div className="flex justify-between items-center gap-2 pb-3 mb-3 border-b border-border-light shrink-0">
        <h2 className="font-medium flex items-center gap-2 text-h3 text-text-primary tracking-tight min-w-0">
          <GridIcon className="w-[15px] h-[15px] text-primary shrink-0" />
          <span className="truncate">{title}</span>
        </h2>
        <ViewAllLink href={viewAllHref} />
      </div>
      {error ? (
        <div className="flex items-start gap-2 text-body-sm text-text-secondary leading-relaxed pr-1">
          <IoAlertCircleOutline className="h-4 w-4 shrink-0 text-text-secondary mt-0.5" aria-hidden="true" />
          <p>{t('overview?.errors?.marketplace')}</p>
        </div>
      ) : loading && stats.length === 0 ? (
        <div className="flex items-center justify-center py-8">
          <EllipseLoader size={64}/>
        </div>
      ) : stats.length === 0 ? (
        <p className="text-body-sm text-text-secondary leading-relaxed pr-1">
          {t('overview?.marketplaceExplore')}
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-3 flex-1 min-h-0">
          {stats.map((stat) => (
            <div
              key={stat.label}
              className="flex flex-col justify-center gap-1 rounded-md border border-border-light bg-bg-white px-3 py-3 min-h-[4.5rem] text-left shadow-sm dark:bg-bg-panel"
            >
              <p className="font-medium text-dashboard-display leading-none text-text-primary tracking-tight">{stat.value}</p>
              <p className="text-body-sm leading-snug text-text-secondary">
                {stat.label}
                {stat.subLabel ? (
                  <>
                    {' '}
                    <span className="text-text-tertiary">({stat.subLabel})</span>
                  </>
                ) : null}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export const MarketplaceDashboard: React.FC = () => {
  const { t } = useTranslation('dashboard');
  const { pathname } = useLocation();
  const { openFavorite } = useOpenFavoriteNavigation();
  const { status: authStatus, userInfo } = useAuth();
  const listWorklistTasks = useListWorklistTasks();
  const getMarketplaceAgents = useGetMarketplaceAgents();
  const marketplaceAgentRecords = useMarketplaceAgentsStore((s) => s.records);
  const marketplaceAgentsLoading = useMarketplaceAgentsStore((s) => s.loading);
  const marketplaceAgentsError = useMarketplaceAgentsStore((s) => s.error);
  const fetchMarketplaceAgents = useMarketplaceAgentsStore((s) => s.fetchAgents);
  const [apiFavorites, setApiFavorites] = useState<FavoriteResponse[]>([]);
  const [favoritesLoadError, setFavoritesLoadError] = useState<string | null>(null);
  /** Merged `created_by_me` + `assigned_to_me` from GET /v1/projects/ (same as `result.all`). */
  const [allProjects, setAllProjects] = useState<ListProjectItemWithMetadata[]>([]);
  const [projectsLoadError, setProjectsLoadError] = useState<string | null>(null);
  const [keyTaskRows, setKeyTaskRows] = useState<KeyTaskRow[]>([]);
  const [keyTasksTotal, setKeyTasksTotal] = useState(0);
  const [keyTasksLoadError, setKeyTasksLoadError] = useState<string | null>(null);
  const [keyTasksLoading, setKeyTasksLoading] = useState(false);

  const projectById = useMemo(() => {
    const m = new Map<string, ListProjectItem>();
    for (const p of allProjects) {
      m.set(p.project_id, p);
    }
    return m;
  }, [allProjects]);

  useEffect(() => {
    if (authStatus !== 'authenticated') {
      setApiFavorites([]);
      setFavoritesLoadError(null);
      return;
    }
    let cancelled = false;
    setFavoritesLoadError(null);
    void fetchFavorites()
      .then((rows) => {
        if (cancelled) return;
        const filtered = rows.filter((r) => r.is_favorite);
        if (import.meta.env.DEV && filtered.length > 0) {
          const sample = filtered[0];
          console.info(
            '[MarketplaceDashboard] /v1/favorites first item keys (expect project_name, description, client_name when API is enriched):',
            Object.keys(sample as unknown as Record<string, unknown>),
          );
        }
        setApiFavorites(filtered);
      })
      .catch((err) => {
        console.error('[MarketplaceDashboard] Failed to load favorites', err);
        if (!cancelled) {
          setApiFavorites([]);
          setFavoritesLoadError(err instanceof Error ? err.message : 'Failed to load favorites');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [authStatus]);

  /**
   * GET /v1/marketplace/get-marketplace-agents — same as `AgentMarketplacePanel` (shared Zustand store).
   * On full dashboard routes, force a refresh so stats refill after refresh or when returning from other pages.
   * Playground overlay keeps pathname `/playground/...` → use cache + TTL to avoid duplicate calls with the panel.
   */
  useEffect(() => {
    if (authStatus !== 'authenticated') return;
    const forceRefresh = isDashboardPathname(pathname);
    void fetchMarketplaceAgents(
      async () => {
        const response = await getMarketplaceAgents();
        return { result: (response.result ?? []) as MarketplaceAgentRecord[] };
      },
      forceRefresh,
    );
  }, [authStatus, pathname, getMarketplaceAgents, fetchMarketplaceAgents]);

  /** GET /v1/worklist/tasks — preview sorted by `assigned_at` desc; cap visible rows to fit the tile. */
  useEffect(() => {
    if (authStatus !== 'authenticated') {
      setKeyTaskRows([]);
      setKeyTasksTotal(0);
      setKeyTasksLoadError(null);
      setKeyTasksLoading(false);
      return;
    }

    let cancelled = false;
    setKeyTasksLoading(true);
    setKeyTasksLoadError(null);
    void listWorklistTasks({ limit: DASHBOARD_KEY_TASKS_FETCH_LIMIT, offset: 0 })
      .then((response) => {
        if (cancelled) return;
        const tasks = Array.isArray(response.tasks) ? response.tasks : [];
        const pendingTasks = tasks.filter((task) => normalizeTaskStatus(task) === 'pending');
        setKeyTaskRows(worklistTasksToKeyTaskPreviewRows(pendingTasks, pendingTasks.length));
        setKeyTasksTotal(
          typeof response.total_pending_task === 'number'
            ? response.total_pending_task
            : pendingTasks.length,
        );
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const message = err instanceof Error ? err.message : 'Failed to load tasks';
        console.error('[MarketplaceDashboard] Failed to load worklist tasks', err);
        setKeyTasksLoadError(message);
        setKeyTaskRows([]);
        setKeyTasksTotal(0);
      })
      .finally(() => {
        if (!cancelled) setKeyTasksLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [authStatus, listWorklistTasks]);

  const marketplaceStats = useMemo(
    () => {
      // Don't show stats when there's an error to prevent flickering from cached data
      if (marketplaceAgentsError) return [];
      // Don't show stats during initial loading to prevent empty cards from showing
      if (marketplaceAgentsLoading && marketplaceAgentRecords.length === 0) return [];
      return buildMarketplaceDashboardStatsFromAgents(marketplaceAgentRecords, {
        loading: false,
      }).map((stat) => ({
        ...stat,
        label: translateMarketplaceStatLabel(stat.label, t),
        subLabel: stat.subLabel
          ? translateMarketplaceStatLabel(stat.subLabel, t)
          : undefined,
      }));
    },
    [marketplaceAgentRecords, marketplaceAgentsLoading, marketplaceAgentsError, t],
  );

  /**
   * Fetch projects whenever authenticated and dashboard is mounted.
   * Works in both full dashboard routes and playground overlay (where pathname is /playground/...).
   */
  useEffect(() => {
    if (authStatus !== 'authenticated') {
      setAllProjects([]);
      setProjectsLoadError(null);
      return;
    }

    let cancelled = false;
    setProjectsLoadError(null);

    void fetchListProjects()
      .then((result) => {
        if (cancelled) return;
        setAllProjects(result.all);
      })
      .catch((err) => {
        console.error('[MarketplaceDashboard] Failed to load dashboard projects', err);
        if (!cancelled) {
          setAllProjects([]);
          setProjectsLoadError(err instanceof Error ? err.message : 'Failed to load projects');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [authStatus]);

  const opportunityItems = useMemo(
    () => allProjects.filter(isOpportunityProject).map((item) => listProjectToDashboardRow(item, t)),
    [allProjects, t],
  );
  const preOpportunityItems = useMemo(
    () => allProjects.filter(isPreOpportunityProject).map((item) => listProjectToDashboardRow(item, t)),
    [allProjects, t],
  );
  const projectItems = useMemo(
    () => allProjects.filter((p) => !!p.updated_at?.trim()).map((item) => listProjectToDashboardRow(item, t)),
    [allProjects, t],
  );

  const summaryCounts = useMemo(
    () => ({
      opportunities: Math.min(
        opportunityItems.length,
        DASHBOARD_VISIBLE_COUNTS.activeOpportunities,
      ),
      projects: Math.min(
        projectItems.length,
        DASHBOARD_VISIBLE_COUNTS.activeProjects,
      ),
      tasks: Math.min(keyTasksTotal, DASHBOARD_VISIBLE_COUNTS.keyTasks),
      favorites: Math.min(apiFavorites.length, DASHBOARD_VISIBLE_COUNTS.favorites),
    }),
    [opportunityItems.length, projectItems.length, apiFavorites.length, keyTasksTotal],
  );

  const data: DashboardOverviewData = useMemo(
    () => ({
      pageTitle: t('overview?.sections?.marketplace'),
      pageSubtitle: t('overview?.snapshotLine'),
      welcome: { snapshotLine: t('overview?.snapshotLine') },
      summaryStats: DASHBOARD_SUMMARY_STATS,
      marketplace: {
        title: t('overview?.sections?.marketplace'),
        viewAllHref: MARKETPLACE_VIEW_ALL_HREF,
        stats: marketplaceStats,
      },
      activeOpportunities: {
        title: t('overview?.sections?.activeOpportunities'),
        viewAllHref: PROJECTS_VIEW_ALL_HREF,
        items: opportunityItems,
      },
      preOpportunities: {
        title: t('overview?.sections?.preOpportunities'),
        viewAllHref: PROJECTS_VIEW_ALL_HREF,
        items: preOpportunityItems,
      },
      activeProjects: {
        title: t('overview?.sections?.activeProjects'),
        viewAllHref: PROJECTS_VIEW_ALL_HREF,
        items: projectItems,
      },
      keyTasks: {
        title: t('overview?.sections?.keyTasks'),
        viewAllHref: WORKLIST_VIEW_ALL_HREF,
        items: keyTaskRows,
      },
      favorites: {
        title: t('overview?.sections?.favorites'),
        viewAllHref: FAVORITES_VIEW_ALL_HREF,
      },
    }),
    [opportunityItems, preOpportunityItems, projectItems, marketplaceStats, keyTaskRows, t],
  );
  // Resolve the greeting name from the auth-context user (BFF-aware)
  // rather than `getStoredUserData()`, which decodes the ID token from
  // localStorage. The BFF flow keeps tokens in an HttpOnly cookie, so
  // `getStoredUserData()` returns `null` here and the chain used to
  // fall through to a literal `'User'` — that's why the dashboard read
  // "Welcome back, User 👋" instead of the actual user's name.
  //
  // Fallback chain (first truthy wins):
  //   1. First whitespace-separated token of `userInfo.name` (e.g.
  //      "Renjitha Ramanujan" → "Renjitha"). The BFF substitutes the
  //      literal string `"User"` when no name claim is available
  //      upstream — we explicitly skip that placeholder so the bare
  //      "Welcome 👋" branch wins instead of greeting the user as
  //      "User".
  //   2. Local part of the user's email (e.g.
  //      "renjitha.ramanujan@accenture.com" → "renjitha.ramanujan").
  //   3. `undefined` — the JSX ternary below renders "Welcome 👋".
  const resolvedName = userInfo?.name?.trim();
  const firstNameFromName =
    resolvedName && resolvedName !== 'User'
      ? resolvedName.split(/\s+/)[0]
      : undefined;
  const firstNameFromEmail = userInfo?.email?.trim().split('@')[0] || undefined;
  const firstName = firstNameFromName ?? firstNameFromEmail;

  return (
    <div className="flex h-full min-h-0 min-w-0 w-full flex-col overflow-hidden bg-transparent font-sans text-text-primary">
      {/* Gutters: Layout / canvas horizontal padding only — full width of main so cards track sidebar open/closed. */}
      <div className="min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden bg-transparent px-0 pt-1">
        <div className="flex w-full min-w-0 flex-col gap-6 md:gap-8">

          <div className="grid min-w-0 grid-cols-1 gap-6 items-stretch lg:grid-cols-3 lg:gap-6">
            <div className="flex min-w-0 flex-col gap-6 rounded-lg border border-border-light bg-gradient-horizontal p-5 shadow-sm md:p-6 lg:col-span-2">
              <div>
                <p className="text-dashboard-display font-medium text-text-primary tracking-tight">
                  {firstName ? t('overview?.welcomeBack', { name: firstName }) : t('overview?.welcome')}
                </p>
                <p className="text-caption text-text-secondary mt-2">{data.welcome.snapshotLine}</p>
                {/* {data.welcome.supportingText ? (
                  <p className="text-helper text-text-secondary mt-3 max-w-3xl leading-relaxed">
                    {data.welcome.supportingText}
                  </p>
                ) : null} */}
              </div>
              <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
                {data.summaryStats.map((stat) => {
                  const n = countForSummaryStat(stat.iconKey, summaryCounts);
                  return (
                    <div
                      key={`${stat.iconKey}-${stat.label}`}
                          className="flex h-36 flex-col items-center justify-center gap-2 rounded-md border border-border-light bg-bg-white px-3 py-4 text-center shadow-sm dark:bg-bg-panel"
                    >
                      <span className="text-primary shrink-0">
                        <SummaryMetricIcon iconKey={stat.iconKey} className="h-5 w-6" />
                      </span>
                      <p
                        className={`text-dashboard-display font-medium tabular-nums leading-none ${n <= 0 ? 'text-text-tertiary' : 'text-text-primary'}`}
                        aria-label={n <= 0 ? t('overview?.summaryNone', { label: translateSummaryStatLabel(stat.iconKey, t) }) : t('overview?.summaryCount', { label: translateSummaryStatLabel(stat.iconKey, t), count: n })}
                      >
                        {n <= 0 ? t('overview?.emptyDash') : n}
                      </p>
                      <p className="text-body-sm font-medium text-text-secondary leading-snug px-1">{translateSummaryStatLabel(stat.iconKey, t)}</p>
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="flex min-h-[280px] min-w-0 lg:col-span-1 lg:min-h-0">
              <MarketplaceCard
                title={data.marketplace.title}
                viewAllHref={data.marketplace.viewAllHref}
                stats={data.marketplace.stats}
                error={marketplaceAgentsError}
                loading={marketplaceAgentsLoading}
                className="w-full lg:h-full"
              />
            </div>
          </div>

          {/* Column rhythm: gap-6 (24px); nested list rows use muted surface inside white/panel sections */}
          <div className="grid min-h-0 min-w-0 grid-cols-1 items-start gap-6 pb-1 xl:grid-cols-3 xl:gap-6">
            <div className="flex min-h-[600px] min-w-0 flex-col gap-6">
              <section className={DASHBOARD_STACKED_PROJECT_SECTION_CLASS}>
                <div className={DASHBOARD_SECTION_HEADER_WRAP_CLASS}>
                  <SectionHeader
                    title={data.activeOpportunities.title}
                    href={data.activeOpportunities.viewAllHref}
                    leadingIcon={
                      <span className="text-primary shrink-0">
                        <SummaryMetricIcon iconKey="opportunities" className="h-5 w-6" />
                      </span>
                    }
                  />
                </div>
                <DashboardHoverScrollableList
                  wrapperClassName={DASHBOARD_SECTION_LIST_WRAP_CLASS}
                  areaClassName={DASHBOARD_PROJECT_LIST_SCROLL_CLASS}
                  areaStyle={ACTIVE_OPPORTUNITIES_SCROLL_STYLE}
                >
                  {projectsLoadError ? (
                    <div className="flex items-start gap-2 text-helper text-text-secondary py-2 leading-relaxed">
                      <IoAlertCircleOutline className="h-4 w-4 shrink-0 text-text-secondary mt-0.5" aria-hidden="true" />
                      <p>{t('overview?.errors?.opportunities')}</p>
                    </div>
                  ) : data.activeOpportunities.items.length === 0 ? (
                    <div className="flex items-start gap-2 text-helper text-text-secondary py-2 leading-relaxed">
                      <IoAlertCircleOutline className="h-4 w-4 shrink-0 text-text-secondary mt-0.5" aria-hidden="true" />
                      <p>{t('overview?.empty?.opportunities')}</p>
                    </div>
                  ) : (
                    data.activeOpportunities.items.map((row) => <ListRowCard key={row.id} row={row} />)
                  )}
                </DashboardHoverScrollableList>
              </section>

              <section className={DASHBOARD_STACKED_PROJECT_SECTION_CLASS}>
                <div className={DASHBOARD_SECTION_HEADER_WRAP_CLASS}>
                  <SectionHeader
                    title={data.preOpportunities.title}
                    href={data.preOpportunities.viewAllHref}
                    leadingIcon={
                      <span className="text-primary shrink-0">
                        <SummaryMetricIcon iconKey="opportunities" className="h-5 w-6" />
                      </span>
                    }
                  />
                </div>
                <DashboardHoverScrollableList
                  wrapperClassName={DASHBOARD_SECTION_LIST_WRAP_CLASS}
                  areaClassName={DASHBOARD_PROJECT_LIST_SCROLL_CLASS}
                  areaStyle={PRE_OPPORTUNITIES_SCROLL_STYLE}
                >
                  {projectsLoadError ? (
                    <div className="flex items-start gap-2 text-helper text-text-secondary py-2 leading-relaxed">
                      <IoAlertCircleOutline className="h-4 w-4 shrink-0 text-text-secondary mt-0.5" aria-hidden="true" />
                      <p>{t('overview?.errors?.preOpportunities')}</p>
                    </div>
                  ) : data.preOpportunities.items.length === 0 ? (
                    <div className="flex items-start gap-2 text-helper text-text-secondary py-2 leading-relaxed">
                      <IoAlertCircleOutline className="h-4 w-4 shrink-0 text-text-secondary mt-0.5" aria-hidden="true" />
                      <p>{t('overview?.empty?.preOpportunities')}</p>
                    </div>
                  ) : (
                    data.preOpportunities.items.map((row) => <ListRowCard key={row.id} row={row} />)
                  )}
                </DashboardHoverScrollableList>
              </section>
            </div>

            <section className={DASHBOARD_SINGLE_PROJECT_SECTION_CLASS}>
              <div className={DASHBOARD_SECTION_HEADER_WRAP_CLASS}>
                <SectionHeader
                  title={data.activeProjects.title}
                  href={data.activeProjects.viewAllHref}
                  leadingIcon={<ProjectsFolderIcon className="h-5 w-5 shrink-0" />}
                />
              </div>
              <DashboardHoverScrollableList
                wrapperClassName={DASHBOARD_SECTION_LIST_WRAP_CLASS}
                areaClassName={DASHBOARD_PROJECT_LIST_SCROLL_CLASS}
                areaStyle={ACTIVE_PROJECTS_SCROLL_STYLE}
              >
                {projectsLoadError ? (
                  <div className="flex items-start gap-2 text-helper text-text-secondary py-2 leading-relaxed">
                    <IoAlertCircleOutline className="h-4 w-4 shrink-0 text-text-secondary mt-0.5" aria-hidden="true" />
                    <p>{t('overview?.errors?.projects')}</p>
                  </div>
                ) : data.activeProjects.items.length === 0 ? (
                  <div className="flex items-start gap-2 text-helper text-text-secondary py-2 leading-relaxed">
                    <IoAlertCircleOutline className="h-4 w-4 shrink-0 text-text-secondary mt-0.5" aria-hidden="true" />
                    <p>{t('overview?.empty?.projects')}</p>
                  </div>
                ) : (
                  data.activeProjects.items.map((row) => <ListRowCard key={row.id} row={row} />)
                )}
              </DashboardHoverScrollableList>
            </section>

            <aside className="flex h-full flex-col gap-6 min-w-0 w-full overflow-visible">
              <section className="dashboard-hover-scroll-card flex min-h-[240px] flex-col overflow-hidden rounded-lg border border-border-light bg-bg-white shadow-sm dark:bg-bg-panel">
                <div className={DASHBOARD_SECTION_HEADER_WRAP_CLASS}>
                  <SectionHeader
                    title={data.keyTasks.title}
                    href={data.keyTasks.viewAllHref}
                    leadingIcon={
                      <span className="text-primary shrink-0">
                        <SummaryMetricIcon iconKey="tasks" className="h-5 w-6" />
                      </span>
                    }
                  />
                </div>
                <DashboardHoverScrollableList
                  wrapperClassName={DASHBOARD_SECTION_LIST_WRAP_CLASS}
                  areaClassName="dashboard-hover-scroll-area flex min-h-0 flex-col gap-3 overflow-y-auto"
                  areaStyle={KEY_TASKS_SCROLL_STYLE}
                >
                  {keyTasksLoadError ? (
                    <div className="flex items-start gap-2 text-helper text-text-secondary py-2 leading-relaxed">
                      <IoAlertCircleOutline className="h-4 w-4 shrink-0 text-text-secondary mt-0.5" aria-hidden="true" />
                      <p>{t('overview?.errors?.tasks')}</p>
                    </div>
                  ) : keyTasksLoading ? (
                    <p className="text-helper text-text-secondary py-2 leading-relaxed">{t('overview?.loadingTasks')}</p>
                  ) : data.keyTasks.items.length === 0 ? (
                    <div className="flex items-start gap-2 text-helper text-text-secondary py-2 leading-relaxed">
                      <IoAlertCircleOutline className="h-4 w-4 shrink-0 text-text-secondary mt-0.5" aria-hidden="true" />
                      <p>{t('overview?.empty?.tasks')}</p>
                    </div>
                  ) : (
                    data.keyTasks.items.map((task) => (
                      <div
                        key={task.id}
                        className="min-w-0 shrink-0 rounded-md border border-border-light bg-bg-white px-3.5 py-3 shadow-sm dark:bg-bg-panel"
                        style={{ height: `${DASHBOARD_COMPACT_ROW_HEIGHT_PX}px`, minHeight: `${DASHBOARD_COMPACT_ROW_HEIGHT_PX}px` }}
                      >
                        <div className="min-w-0 overflow-hidden">
                          <TruncatedWithTooltip
                            text={task.taskName}
                            className="block min-w-0 truncate font-medium text-body-md-large text-text-primary tracking-tight"
                          />
                        </div>
                        <div className="mt-1.5 min-w-0 overflow-hidden">
                          <TruncatedWithTooltip
                            text={task.client}
                            className="block min-w-0 truncate text-body-md-large text-text-secondary"
                          />
                        </div>
                      </div>
                    ))
                  )}
                </DashboardHoverScrollableList>
              </section>

              <section className="dashboard-hover-scroll-card flex min-h-[240px] flex-col overflow-hidden rounded-lg border border-border-light bg-bg-white shadow-sm dark:bg-bg-panel">
                <div className={DASHBOARD_SECTION_HEADER_WRAP_CLASS}>
                  <SectionHeader
                    title={data.favorites.title}
                    href={data.favorites.viewAllHref}
                    leadingIcon={
                      <span className="text-primary shrink-0">
                        <IoBookmarkOutline className="h-4 w-4" aria-hidden />
                      </span>
                    }
                  />
                </div>
                <DashboardHoverScrollableList
                  wrapperClassName={DASHBOARD_SECTION_LIST_WRAP_CLASS}
                  areaClassName="dashboard-hover-scroll-area flex min-h-0 flex-col gap-3 overflow-y-auto"
                  areaStyle={FAVORITES_SCROLL_STYLE}
                >
                  {favoritesLoadError ? (
                    <div className="flex items-start gap-2 text-helper text-text-secondary py-2 leading-relaxed">
                      <IoAlertCircleOutline className="h-4 w-4 shrink-0 text-text-secondary mt-0.5" aria-hidden="true" />
                      <p>{t('overview?.errors?.favorites')}</p>
                    </div>
                  ) : apiFavorites.length > 0 ? (
                    apiFavorites.map((source) => {
                      const row = favoriteResponseToListRow(source, projectById, t);
                      return (
                        <FavoriteListRowCard
                          key={row.id}
                          row={row}
                          source={source}
                          onOpen={(f) => void openFavorite(f)}
                        />
                      );
                    })
                  ) : (
                    <div className="flex items-start gap-2 text-helper text-text-secondary py-2 leading-relaxed">
                      <IoAlertCircleOutline className="h-4 w-4 shrink-0 text-text-secondary mt-0.5" aria-hidden="true" />
                      <p>{t('overview?.empty?.favorites')}</p>
                    </div>
                  )}
                </DashboardHoverScrollableList>
              </section>
            </aside>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MarketplaceDashboard;