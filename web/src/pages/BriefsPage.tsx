import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import type { ListProjectItemWithMetadata } from '../api/session-api';
import { useListProjects } from '../api/session-api';
// import { useAuth } from '../auth/hooks/useAuth'; // uncomment when Amara persona is retired
import { listProjectBriefs } from '../api/ump-api';
import { ROUTE_PATHS } from '../router/routes';

interface Assignee { initials: string; color: string }

interface ProjectRow {
  id: string;
  title: string;
  description?: string;
  deliveryDate: string;
  assignees: Assignee[];
  progress: number;
  status: 'Active' | 'Ready' | 'In Review';
  initial: string;
  initialBg: string;
}

const DEV_MOCK_PROJECTS: ProjectRow[] = [
  {
    id: 'spring-2025',
    title: 'Spring campaign 2025',
    description: 'Brand1 skincare — sustainability positioning',
    deliveryDate: 'Apr 1',
    assignees: [
      { initials: 'AK', color: '#c7d2fe' },
      { initials: 'SJ', color: '#fde68a' },
      { initials: 'TR', color: '#bfdbfe' },
    ],
    progress: 30,
    status: 'Active',
    initial: 'B.',
    initialBg: '#e2e8f0',
  },
  {
    id: 'emea-q3',
    title: 'Travel benefit 2025',
    description: 'Mid-year retention push',
    deliveryDate: 'Jun 15',
    assignees: [
      { initials: 'ML', color: '#d1fae5' },
      { initials: 'DP', color: '#fde68a' },
    ],
    progress: 60,
    status: 'Ready',
    initial: 'T.',
    initialBg: '#fde68a',
  },
  {
    id: 'test-proj',
    title: 'Spring campaign 2024',
    description: 'Brand1 skincare — completed',
    deliveryDate: 'Apr 1, 2024',
    assignees: [
      { initials: 'AK', color: '#c7d2fe' },
      { initials: 'SJ', color: '#fde68a' },
    ],
    progress: 100,
    status: 'Ready',
    initial: 'B.',
    initialBg: '#e2e8f0',
  },
];

// Colour palettes for avatar chips and project initials.
// Deterministic by position so the same project always gets the same colour
// within a session (no randomness, no mock-data coupling).
const AVATAR_COLORS = ['#c7d2fe', '#fde68a', '#bfdbfe', '#d1fae5', '#f5d0fe', '#fed7aa'];
const INITIAL_BG    = ['#e2e8f0', '#fde68a', '#d1fae5', '#fee2e2', '#e0e7ff'];

const STATUS_MAP: Record<string, ProjectRow['status']> = {
  active:    'Active',
  ready:     'Ready',
  in_review: 'In Review',
  inreview:  'In Review',
};

/** Map a real API project to the display row shape — no mock data involved. */
function mapApiProject(p: ListProjectItemWithMetadata, index: number): ProjectRow {
  const assignees: Assignee[] = (p.team_members ?? []).slice(0, 3).map((m, mi) => ({
    initials: `${m.first_name[0] ?? ''}${m.last_name[0] ?? ''}`.toUpperCase(),
    color: AVATAR_COLORS[mi % AVATAR_COLORS.length],
  }));

  const deliveryDate = p.project_end_date
    ? new Date(p.project_end_date).toLocaleDateString('en-GB', { month: 'short', day: 'numeric' })
    : '—';

  return {
    id:          p.project_id,
    title:       p.project_name,
    description: p.description ?? '',
    deliveryDate,
    assignees,
    progress:    0,   // not provided by the API; reserved for a future field
    status:      STATUS_MAP[(p.status ?? '').toLowerCase()] ?? 'Active',
    initial:     `${(p.project_name[0] ?? '?').toUpperCase()}.`,
    initialBg:   INITIAL_BG[index % INITIAL_BG.length],
  };
}

function StatusBadge({ status }: { status: ProjectRow['status'] }) {
  const cls =
    status === 'In Review'
      ? 'bg-amber-50 text-amber-700 border-amber-100'
      : 'bg-emerald-50 text-emerald-700 border-emerald-100';
  return (
    <span className={`px-3 py-1 rounded-full text-[12px] font-medium border ${cls}`}>
      {status}
    </span>
  );
}

function ProgressBar({ value }: { value: number }) {
  return (
    <div className="flex items-center gap-3">
      <div className="flex-1 h-1.5 bg-[#e8eaed] rounded-full overflow-hidden">
        <div
          className="h-full bg-emerald-500 rounded-full transition-all"
          style={{ width: `${value}%` }}
        />
      </div>
      <span className="text-[12px] text-[#75787a] w-8 text-right">{value}%</span>
    </div>
  );
}

export default function BriefsPage() {
  const navigate = useNavigate();
  // const { user } = useAuth(); // uncomment when Amara persona is retired
  const listProjects = useListProjects();
  const [rows, setRows] = useState<ProjectRow[]>(DEV_MOCK_PROJECTS);
  const [loading, setLoading] = useState(true);
  const [inReview, setInReview] = useState<Set<string>>(new Set());
  const [statusLoading, setStatusLoading] = useState(false);

  // Demo persona: "Amara" is the documented UMP demo user — keep hardcoded until
  // the team agrees to switch to the real authenticated user name.
  // To enable: uncomment the three lines below and replace the h1 content.
  // const hour = new Date().getHours();
  // const timeGreeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  // const firstName = user?.name?.split(' ')[0] ?? 'there';

  useEffect(() => {
    const fetchProjects = async () => {
      try {
        const result = await listProjects();
        if (result.all.length > 0) {
          setRows(result.all.map(mapApiProject));
        }
      } catch {
        // stay with mock data
      } finally {
        setLoading(false);
      }
    };
    void fetchProjects();
  }, [listProjects]);

  // Fetch real brief status from the API for each project.
  // Runs after the project rows are loaded; silently ignores per-project
  // failures so a single 404 doesn't blank the whole list.
  useEffect(() => {
    if (loading || rows === DEV_MOCK_PROJECTS) return;
    const fetchStatuses = async () => {
      setStatusLoading(true);
      const results = await Promise.allSettled(
        rows.map((r) =>
          listProjectBriefs(r.id).then(
            (briefs) => [r.id, briefs.some((b) => b.state === 'InReview')] as const,
          ),
        ),
      );
      const ids = new Set<string>();
      for (const result of results) {
        if (result.status === 'fulfilled' && result.value[1]) {
          ids.add(result.value[0]);
        }
      }
      setInReview(ids);
      setStatusLoading(false);
    };
    void fetchStatuses();
  }, [loading, rows]);

  const displayRows: ProjectRow[] = rows.map((r) =>
    inReview.has(r.id) ? { ...r, status: 'In Review' as const } : r,
  );

  return (
    <div
      className="min-h-screen"
      style={{ background: 'var(--color-cream, #f8f5f1)', fontFamily: 'inherit' }}
    >
      <div className="max-w-[900px] mx-auto px-10 pt-14 pb-20">
        {/* Header */}
        <div className="flex items-start justify-between mb-10">
          <div>
            <h1 className="text-[48px] font-semibold tracking-tight text-[#1b203c] leading-tight mb-5">
              Good morning, Amara
              {/* Switch to dynamic greeting once persona is retired: {timeGreeting}, {firstName} */}
            </h1>
            <button
              type="button"
              disabled={loading}
              onClick={() => navigate(`${ROUTE_PATHS.HOME}/projects/${rows[0].id}/brief/new`)}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-white border border-[#d8dce0] rounded-full text-[14px] font-medium text-[#1b203c] hover:bg-[#f0f2f4] disabled:opacity-40 disabled:cursor-not-allowed transition shadow-sm"
            >
              <span className="text-lg leading-none">+</span> Create new brief
            </button>
          </div>
          <div className="flex gap-2 mt-2">
            <button type="button" className="w-10 h-10 rounded-full bg-white border border-[#d8dce0] flex items-center justify-center text-[#75787a] hover:bg-[#f0f2f4] transition">
              <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            </button>
            <button type="button" className="w-10 h-10 rounded-full bg-white border border-[#d8dce0] flex items-center justify-center text-[#75787a] hover:bg-[#f0f2f4] transition">
              <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 01-3.46 0"/></svg>
            </button>
          </div>
        </div>

        {/* Project list card */}
        <div className="bg-white/80 backdrop-blur-sm rounded-3xl border border-[#e0ddd9] p-8 shadow-sm">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-[20px] font-semibold text-[#1b203c]">Project list</h2>
            <button type="button" className="inline-flex items-center gap-1 text-[12px] text-[#75787a] hover:text-[#1b203c] transition">
              See all
              <svg width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><polyline points="9 18 15 12 9 6"/></svg>
            </button>
          </div>

          {/* Column headers */}
          <div className="grid grid-cols-[2fr_1fr_1fr_1.4fr_0.8fr] gap-4 px-2 pb-3 border-b border-[#f0eee9] text-[11px] font-medium uppercase tracking-wider text-[#a0a7b0]">
            <div>Project</div>
            <div>Delivery date</div>
            <div>Assignee</div>
            <div>Progress</div>
            <div>Status</div>
          </div>

          {loading && (
            <div className="py-8 text-center text-[14px] text-[#75787a]">Loading projects…</div>
          )}

          {/* Rows */}
          {!loading && displayRows.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => navigate(`${ROUTE_PATHS.HOME}/ump/projects/${p.id}`)}
              className="w-full grid grid-cols-[2fr_1fr_1fr_1.4fr_0.8fr] gap-4 px-2 py-4 items-center hover:bg-[#faf8f5] transition border-b border-[#f0eee9]/70 last:border-0 text-left"
            >
              {/* Project */}
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="w-9 h-9 shrink-0 rounded-full flex items-center justify-center text-[13px] font-semibold text-[#4a5568]"
                  style={{ background: p.initialBg }}
                >
                  {p.initial}
                </div>
                <div className="min-w-0">
                  <div className="text-[14px] font-medium text-[#1b203c] truncate">{p.title}</div>
                  {p.description && (
                    <div className="text-[12px] text-[#75787a] truncate">{p.description}</div>
                  )}
                </div>
              </div>

              {/* Delivery date */}
              <div className="text-[13px] text-[#1b203c]">{p.deliveryDate}</div>

              {/* Assignees */}
              <div className="flex -space-x-1.5">
                {p.assignees.map((a) => (
                  <div
                    key={a.initials}
                    className="w-7 h-7 rounded-full border-2 border-white flex items-center justify-center text-[10px] font-semibold text-[#4a5568]"
                    style={{ background: a.color }}
                  >
                    {a.initials}
                  </div>
                ))}
              </div>

              {/* Progress */}
              <ProgressBar value={p.progress} />

              {/* Status */}
              <StatusBadge status={p.status} />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}


