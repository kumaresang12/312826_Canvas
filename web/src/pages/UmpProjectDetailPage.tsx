/**
 * UmpProjectDetailPage — lightweight project detail for the UMP brief flow.
 *
 * Matches the prototype at localhost:3100/projects/[id] exactly:
 *   - Project header (avatar, title, code, action icons)
 *   - Four metadata cards: Delivery date, Team, Project memory, Stage
 *   - AI Tools | Tasks tab switcher
 *   - Foundation / Ideation / Production tool grid
 *
 * Uses fully local mock data — no Canvas backend call required. This lets
 * local devs without VPN run the full brief creation flow end-to-end.
 * Route: /home/ump/projects/:projectId  (bypassLayout: true)
 */

import { useEffect, useState } from 'react';
import {
  LuChartColumnIncreasing,
  LuFileText,
  LuImage,
  LuMicroscope,
  LuRocket,
  LuSend,
  LuType,
} from 'react-icons/lu';
import { useNavigate, useParams } from 'react-router-dom';

import { listProjectBriefs } from '../api/ump-api';

// ---------------------------------------------------------------------------
// Mock data — mirrors BriefsPage.DEV_MOCK_PROJECTS
// ---------------------------------------------------------------------------
interface Assignee { initials: string; color: string }

interface ProjectMeta {
  title: string;
  description: string;
  code: string;
  deliveryDate: string;
  daysLeft: number;
  assignees: Assignee[];
  memoryItems: number;
  stage: string;
  stageProgress: number; // 0–100
  initial: string;
  initialBg: string;
}

const PROJECT_META: Record<string, ProjectMeta> = {
  'spring-2025': {
    title: 'Spring campaign 2025',
    description: 'Brand1 skincare — sustainability positioning',
    code: 'A9X7B2QK',
    deliveryDate: 'Apr 1',
    daysLeft: 42,
    assignees: [
      { initials: 'AK', color: '#c7d2fe' },
      { initials: 'SJ', color: '#fde68a' },
      { initials: 'TR', color: '#bfdbfe' },
    ],
    memoryItems: 14,
    stage: 'Briefing',
    stageProgress: 20,
    initial: 'B.',
    initialBg: '#e2e8f0',
  },
  'emea-q3': {
    title: 'Travel benefit 2025',
    description: 'Mid-year retention push',
    code: 'E3Q7R1MZ',
    deliveryDate: 'Jun 15',
    daysLeft: 116,
    assignees: [
      { initials: 'ML', color: '#d1fae5' },
      { initials: 'DP', color: '#fde68a' },
    ],
    memoryItems: 9,
    stage: 'Ideation',
    stageProgress: 55,
    initial: 'T.',
    initialBg: '#fde68a',
  },
  'test-proj': {
    title: 'Spring campaign 2024',
    description: 'Brand1 skincare — completed',
    code: 'T1P5V0WX',
    deliveryDate: 'Apr 1, 2024',
    daysLeft: 0,
    assignees: [
      { initials: 'AK', color: '#c7d2fe' },
      { initials: 'SJ', color: '#fde68a' },
    ],
    memoryItems: 22,
    stage: 'Production',
    stageProgress: 100,
    initial: 'B.',
    initialBg: '#e2e8f0',
  },
};

const DEFAULT_META: ProjectMeta = {
  title: 'New Project',
  description: '',
  code: 'NEWPROJ1',
  deliveryDate: 'TBD',
  daysLeft: 0,
  assignees: [{ initials: 'AK', color: '#c7d2fe' }],
  memoryItems: 0,
  stage: 'Briefing',
  stageProgress: 10,
  initial: 'N.',
  initialBg: '#e2e8f0',
};

// ---------------------------------------------------------------------------
// AI Tools data — same as ProjectDetailPage.AI_TOOL_GROUPS
// ---------------------------------------------------------------------------
type AiToolId =
  | 'desk-research'
  | 'marketing-insights'
  | 'brief-creation'
  | 'image-creation'
  | 'copy-creation'
  | 'asset-export'
  | 'campaign-launch';

interface AiTool {
  id: AiToolId;
  name: string;
  Icon: React.ComponentType<{ size?: number; strokeWidth?: number; className?: string }>;
  sessions: number;
  primary?: boolean;
}

const AI_TOOL_GROUPS: { group: string; tools: AiTool[] }[] = [
  {
    group: 'Foundation',
    tools: [
      { id: 'desk-research', name: 'Desk Research', Icon: LuMicroscope, sessions: 3 },
      { id: 'marketing-insights', name: 'Marketing Insights', Icon: LuChartColumnIncreasing, sessions: 1 },
      { id: 'brief-creation', name: 'Brief Creation', Icon: LuFileText, sessions: 4, primary: true },
    ],
  },
  {
    group: 'Ideation',
    tools: [
      { id: 'image-creation', name: 'Image Creation', Icon: LuImage, sessions: 0 },
      { id: 'copy-creation', name: 'Copy Creation', Icon: LuType, sessions: 0 },
    ],
  },
  {
    group: 'Production',
    tools: [
      { id: 'asset-export', name: 'Asset Export', Icon: LuSend, sessions: 0 },
      { id: 'campaign-launch', name: 'Campaign Launch', Icon: LuRocket, sessions: 0 },
    ],
  },
];

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------
export default function UmpProjectDetailPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<'ai-tools' | 'tasks'>('ai-tools');
  const [briefInReview, setBriefInReview] = useState(false);

  const meta = (projectId && PROJECT_META[projectId]) ? PROJECT_META[projectId] : DEFAULT_META;

  useEffect(() => {
    if (!projectId) return;
    listProjectBriefs(projectId)
      .then((briefs) => setBriefInReview(briefs.some((b) => b.state === 'InReview')))
      .catch(() => { /* non-critical — badge stays hidden on error */ });
  }, [projectId]);

  function handleBriefCreationClick() {
    if (projectId) navigate(`/home/projects/${projectId}/brief/new`);
  }

  return (
    <div
      className="min-h-screen"
      style={{ background: 'var(--color-cream, #f8f5f1)', fontFamily: 'inherit' }}
    >
      <div className="max-w-[900px] mx-auto px-10 pt-10 pb-20">

        {/* ── Project header ───────────────────────────────────────────── */}
        <div className="flex items-start justify-between mb-8">
          <div className="flex items-center gap-4">
            <div
              className="w-14 h-14 rounded-full flex items-center justify-center text-[18px] font-semibold text-[#4a5568] shrink-0"
              style={{ background: meta.initialBg }}
            >
              {meta.initial}
            </div>
            <div>
              <h1 className="text-[28px] font-semibold text-[#1b203c] tracking-tight leading-tight">
                {meta.title}
              </h1>
              <p className="text-[13px] text-[#75787a] mt-0.5">{meta.code}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 mt-1">
            <button type="button" className="w-9 h-9 rounded-full bg-white border border-[#d8dce0] flex items-center justify-center text-[#75787a] hover:bg-[#f0f2f4] transition">
              <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/></svg>
            </button>
            <button type="button" className="w-9 h-9 rounded-full bg-white border border-[#d8dce0] flex items-center justify-center text-[#75787a] hover:bg-[#f0f2f4] transition">
              <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-2 2 2 2 0 01-2-2v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83 0 2 2 0 010-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 01-2-2 2 2 0 012-2h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 010-2.83 2 2 0 012.83 0l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 012-2 2 2 0 012 2v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 0 2 2 0 010 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 012 2 2 2 0 01-2 2h-.09a1.65 1.65 0 00-1.51 1z"/></svg>
            </button>
          </div>
        </div>

        {/* ── Metadata cards ───────────────────────────────────────────── */}
        <div className="grid grid-cols-4 gap-4 mb-8">
          {/* Delivery date */}
          <div className="bg-white rounded-2xl border border-[#e0ddd9] p-5">
            <div className="flex items-center justify-between mb-3">
              <span className="text-[12px] text-[#75787a]">Delivery date</span>
              <svg width="14" height="14" fill="none" stroke="#b0b7bf" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/></svg>
            </div>
            <div className="text-[24px] font-semibold text-[#1b203c] leading-tight">{meta.deliveryDate}</div>
            {meta.daysLeft > 0 && (
              <div className="text-[12px] text-[#75787a] mt-1">{meta.daysLeft} days left</div>
            )}
          </div>

          {/* Team */}
          <div className="bg-white rounded-2xl border border-[#e0ddd9] p-5">
            <div className="flex items-center justify-between mb-3">
              <span className="text-[12px] text-[#75787a]">Team</span>
              <svg width="14" height="14" fill="none" stroke="#b0b7bf" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/></svg>
            </div>
            <div className="flex -space-x-2 mb-2">
              {meta.assignees.map((a) => (
                <div
                  key={a.initials}
                  className="w-8 h-8 rounded-full border-2 border-white flex items-center justify-center text-[11px] font-semibold text-[#4a5568]"
                  style={{ background: a.color }}
                >
                  {a.initials}
                </div>
              ))}
            </div>
            <div className="text-[12px] text-[#75787a]">{meta.assignees.length} members</div>
          </div>

          {/* Project memory */}
          <div className="bg-white rounded-2xl border border-[#e0ddd9] p-5">
            <div className="flex items-center justify-between mb-3">
              <span className="text-[12px] text-[#75787a]">Project memory</span>
              <svg width="14" height="14" fill="none" stroke="#b0b7bf" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/></svg>
            </div>
            <div className="text-[24px] font-semibold text-[#1b203c] leading-tight">{meta.memoryItems} items</div>
          </div>

          {/* Stage */}
          <div className="bg-white rounded-2xl border border-[#e0ddd9] p-5">
            <div className="flex items-center justify-between mb-3">
              <span className="text-[12px] text-[#75787a]">Stage</span>
              <svg width="14" height="14" fill="none" stroke="#b0b7bf" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/></svg>
            </div>
            <div className="text-[24px] font-semibold text-[#1b203c] leading-tight mb-2">{meta.stage}</div>
            <div className="h-1.5 bg-[#e8eaed] rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-500 rounded-full transition-all"
                style={{ width: `${meta.stageProgress}%` }}
              />
            </div>
          </div>
        </div>

        {/* ── Tabs ─────────────────────────────────────────────────────── */}
        <div className="flex gap-6 border-b border-[#e8eaed] mb-6">
          {(['ai-tools', 'tasks'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={[
                'pb-3 text-[14px] font-medium transition border-b-2 -mb-px',
                activeTab === tab
                  ? 'text-[#1b203c] border-[#1b203c]'
                  : 'text-[#75787a] border-transparent hover:text-[#1b203c]',
              ].join(' ')}
            >
              {tab === 'ai-tools' ? 'AI Tools' : 'Tasks'}
            </button>
          ))}
        </div>

        {/* ── AI Tools grid ─────────────────────────────────────────────── */}
        {activeTab === 'ai-tools' && (
          <div>
            {AI_TOOL_GROUPS.map(({ group, tools }) => (
              <div key={group} className="mb-6">
                <div className="text-[12px] font-medium text-[#75787a] mb-3">{group}</div>
                <div className="grid grid-cols-3 gap-4">
                  {tools.map((tool) => {
                    const { Icon } = tool;
                    const isPrimary = tool.primary === true;
                    const isClickable = tool.id === 'brief-creation';
                    const showInReview = isClickable && briefInReview;
                    return (
                      <div
                        key={tool.id}
                        role={isClickable ? 'button' : undefined}
                        tabIndex={isClickable ? 0 : undefined}
                        onClick={isClickable ? handleBriefCreationClick : undefined}
                        onKeyDown={
                          isClickable
                            ? (e) => {
                                if (e.key === 'Enter' || e.key === ' ') handleBriefCreationClick();
                              }
                            : undefined
                        }
                        className={[
                          'rounded-2xl border p-5 flex flex-col justify-between transition',
                          'min-h-[130px]',
                          isPrimary
                            ? 'border-[#1b203c] bg-white cursor-pointer hover:shadow-md'
                            : 'border-[#e0ddd9] bg-white/60 opacity-60 cursor-default',
                        ].join(' ')}
                      >
                        <Icon size={20} strokeWidth={1.5} className="text-[#1b203c]" />
                        <div>
                          <div className="text-[14px] font-semibold text-[#1b203c]">{tool.name}</div>
                          <div className="text-[12px] text-[#75787a] mt-0.5">
                            {showInReview
                              ? <span className="text-amber-600 font-medium">In Review</span>
                              : `${tool.sessions} session${tool.sessions !== 1 ? 's' : ''}`}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'tasks' && (
          <div className="py-12 text-center text-[14px] text-[#75787a]">
            No tasks yet for this project.
          </div>
        )}
      </div>
    </div>
  );
}
