import React, { useState } from 'react';
import './WorklistTable.css';

// ── Inline SVG icons (paths from @untitledui/icons) ──────────────────────────

const SearchIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
      d="m21 21-6-6m2-5a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z" />
  </svg>
);

const FilterLinesIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
      d="M3 6h18M7 12h10M11 18h2" />
  </svg>
);

const SwitchVerticalIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
      d="M7 16V4m0 0L3 8m4-4 4 4M17 8v12m0 0 4-4m-4 4-4-4" />
  </svg>
);

const SortArrowsIcon = () => (
  <svg width="14" height="10" viewBox="0 0 14 10" fill="none" aria-hidden="true">
    <path stroke="#1b203c" strokeWidth="1.33" strokeLinecap="round" strokeLinejoin="round"
      d="M1 3 4 0l3 3" />
    <path stroke="#1b203c" strokeWidth="1.33" strokeLinecap="round" strokeLinejoin="round"
      d="m7 7 3 3 3-3" />
  </svg>
);

const DotsVerticalIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
      d="M12 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2Zm0-7a1 1 0 1 0 0-2 1 1 0 0 0 0 2Zm0 14a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z" />
  </svg>
);

const ArrowNarrowRightIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
      d="M4 12h16m-6-6 6 6-6 6" />
  </svg>
);

// ── Types ─────────────────────────────────────────────────────────────────────

export type TaskType = 'input-required' | 'approval' | 'review';

export type StatusVariant = 'awaiting-input' | 'completed' | 'mark-as-completed';

export interface WorklistRow {
  id: string | number;
  client: string;
  project: string;
  step: string;
  task: TaskType;
  status: StatusVariant;
  /** When true the row gets a highlighted background and the navigate arrow is shown. */
  isActive?: boolean;
}

export interface WorklistTableProps {
  title?: string;
  subtitle?: string;
  rows?: WorklistRow[];
  /** Controls visibility of the search + filter/sort toolbar. Defaults to true. */
  showFilter?: boolean;
  onSearch?: (query: string) => void;
  onFilter?: () => void;
  onSort?: () => void;
  onRowAction?: (id: string | number) => void;
  onRowNavigate?: (id: string | number) => void;
  className?: string;
}

// ── Config maps ───────────────────────────────────────────────────────────────

const TASK_CONFIG: Record<TaskType, { label: string; dotColor: string }> = {
  'input-required': { label: 'Input Required', dotColor: '#eb4e3d' },
  approval:         { label: 'Approval',        dotColor: '#7c3aed' },
  review:           { label: 'Review',           dotColor: '#46afb8' },
};

const STATUS_CONFIG: Record<StatusVariant, { label: string; mod: string }> = {
  'awaiting-input':    { label: 'Awaiting Input',    mod: 'wt-badge--awaiting'  },
  completed:           { label: 'Completed',          mod: 'wt-badge--completed' },
  'mark-as-completed': { label: 'Mark as Completed',  mod: 'wt-badge--action'    },
};

// ── Default sample data ───────────────────────────────────────────────────────

const DEFAULT_ROWS: WorklistRow[] = [
  { id: 1, client: 'Bluewave',  project: 'Diwali Demand Spike Optimization', step: 'Storage Capacity Assessment', task: 'input-required', status: 'awaiting-input',    isActive: true },
  { id: 2, client: 'Amce Org',  project: 'Scope Definition',                 step: 'API Documentation',           task: 'approval',       status: 'completed'                         },
  { id: 3, client: 'Stark Inc', project: 'Sprint Planning',                  step: 'Infrastructure Setup',        task: 'input-required', status: 'mark-as-completed'                 },
  { id: 4, client: 'Bluewave',  project: 'Backend Architecture',             step: 'Security Audit',              task: 'input-required', status: 'completed'                         },
  { id: 5, client: 'Stark Inc', project: 'Database Migration',               step: 'Performance Optimization',    task: 'approval',       status: 'completed'                         },
  { id: 6, client: 'Bluewave',  project: 'Frontend Development',             step: 'Content Creation',            task: 'review',         status: 'mark-as-completed'                 },
];

// ── Filter toolbar (kept separate so visibility is independently controlled) ─

export interface WorklistFilterBarProps {
  value: string;
  onChange: (value: string) => void;
  onFilter?: () => void;
  onSort?: () => void;
}

export const WorklistFilterBar: React.FC<WorklistFilterBarProps> = ({
  value,
  onChange,
  onFilter,
  onSort,
}) => (
  <div className="wt-toolbar" data-node-id="18428:269226">
    <div className="wt-toolbar__search" data-node-id="18428:269227">
      <span className="wt-toolbar__search-icon"><SearchIcon /></span>
      <input
        type="search"
        className="wt-toolbar__search-input"
        placeholder="Search projects or clients..."
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label="Search projects or clients"
      />
    </div>
    <div className="wt-toolbar__buttons">
      <button className="wt-toolbar__btn" onClick={onFilter} aria-label="Filter">
        <FilterLinesIcon />
      </button>
      <button className="wt-toolbar__btn" onClick={onSort} aria-label="Sort">
        <SwitchVerticalIcon />
      </button>
    </div>
  </div>
);

// ── Main component ────────────────────────────────────────────────────────────

/**
 * WorklistTable
 *
 * Implements Figma node 18428:269218 from AI-Reinvention-UIUX.
 * Displays a titled data table with an optional search/filter toolbar.
 *
 * Set `showFilter={false}` to hide the search bar and filter/sort controls.
 */
export const WorklistTable: React.FC<WorklistTableProps> = ({
  title = 'My Worklist',
  subtitle = 'Tasks assigned to you across all projects',
  rows = DEFAULT_ROWS,
  showFilter = true,
  onSearch,
  onFilter,
  onSort,
  onRowAction,
  onRowNavigate,
  className,
}) => {
  const [searchQuery, setSearchQuery] = useState('');

  const handleSearch = (q: string) => {
    setSearchQuery(q);
    onSearch?.(q);
  };

  const rootClass = ['worklist-table', className].filter(Boolean).join(' ');

  return (
    <div className={rootClass} data-node-id="18428:269218">
      {/* Title block */}
      <div className="worklist-table__header" data-node-id="18428:269220">
        <h2 className="worklist-table__title" data-node-id="18428:269223">{title}</h2>
        <p className="worklist-table__subtitle" data-node-id="18428:269225">{subtitle}</p>
      </div>

      {/* Filter toolbar — controlled by showFilter prop */}
      {showFilter && (
        <WorklistFilterBar
          value={searchQuery}
          onChange={handleSearch}
          onFilter={onFilter}
          onSort={onSort}
        />
      )}

      {/* Data table */}
      <div className="worklist-table__scroll" data-node-id="18428:269241">
        <table className="worklist-table__table" data-node-id="18428:269242">
          <colgroup>
            <col /><col /><col /><col /><col /><col />
          </colgroup>
          <thead>
            <tr>
              {(['Client', 'Project', 'Steps', 'Task', 'Status', ''] as const).map((col, i) => (
                <th key={i} className="worklist-table__th">
                  {col && (
                    <>
                      <span>{col}</span>
                      <span className="worklist-table__sort-icon"><SortArrowsIcon /></span>
                    </>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const task   = TASK_CONFIG[row.task];
              const status = STATUS_CONFIG[row.status];
              return (
                <tr
                  key={row.id}
                  className={`worklist-table__tr${row.isActive ? ' worklist-table__tr--active' : ''}`}
                >
                  {/* Client */}
                  <td className="worklist-table__td worklist-table__td--bold">{row.client}</td>
                  {/* Project */}
                  <td className="worklist-table__td worklist-table__td--muted">{row.project}</td>
                  {/* Steps */}
                  <td className="worklist-table__td worklist-table__td--muted">{row.step}</td>
                  {/* Task */}
                  <td className="worklist-table__td">
                    <span className="worklist-table__task">
                      <span
                        className="worklist-table__dot"
                        style={{ backgroundColor: task.dotColor }}
                        aria-hidden="true"
                      />
                      <span className="worklist-table__td--muted">{task.label}</span>
                    </span>
                  </td>
                  {/* Status */}
                  <td className="worklist-table__td">
                    <span className={`wt-badge ${status.mod}`}>{status.label}</span>
                  </td>
                  {/* Actions */}
                  <td className="worklist-table__td worklist-table__td--actions">
                    <button
                      className="worklist-table__icon-btn"
                      onClick={() => onRowAction?.(row.id)}
                      aria-label="More options"
                    >
                      <DotsVerticalIcon />
                    </button>
                    {row.isActive && (
                      <button
                        className="worklist-table__nav-btn"
                        onClick={() => onRowNavigate?.(row.id)}
                        aria-label="Open"
                      >
                        <ArrowNarrowRightIcon />
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default WorklistTable;
