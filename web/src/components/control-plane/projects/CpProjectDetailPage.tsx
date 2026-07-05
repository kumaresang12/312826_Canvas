/**
 * Control Plane — Project Detail view.
 * Same UIUX as ProjectDetailPage. Uses mock data; swap for real API later.
 */
import { useEffect, useState } from 'react';
import { MdClose } from 'react-icons/md';
import { RiArrowLeftLine, RiEditLine } from 'react-icons/ri';

import AppTooltip from '../../AppTooltip';
import { MOCK_CP_PROJECT_DETAILS } from '../../../mocks/controlPlane/mockCpProjects';

import FolderOpenIcon from '../../../icons/folder-green.svg';
import CalendarIcon   from '../../../icons/calendar.svg';

// ── Types ──────────────────────────────────────────────────────────────────────

interface TeamMember {
  id: string;
  first_name: string;
  last_name: string;
  role: string;
  email?: string;
}

interface ProjectDetail {
  project_id: string;
  project_name: string;
  description: string | null;
  client: string | null;
  industry: string[];
  project_type: string | null;
  status: string | null;
  project_start_date: string | null;
  project_end_date: string | null;
  team_members: TeamMember[];
  models: string[];
  agent_selection_policy: string | null;
  context: { title: string; description: string }[];
  external_config: { itsm?: { github_url?: string; github_branch?: string } | null } | null;
  created_at: string;
  updated_at: string;
}

// ── Helpers ────────────────────────────────────────────────────────────────────

function formatDate(d: string | null | undefined): string {
  if (!d) return '—';
  try {
    return new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  } catch {
    return '—';
  }
}

const AVATAR_COLORS = ['bg-emerald-300/20', 'bg-blue-100', 'bg-yellow-100', 'bg-pink-300/20', 'bg-purple-300/20'];
const getAvatarColor = (i: number) => AVATAR_COLORS[i % AVATAR_COLORS.length];

const STATUS_STYLES: Record<string, string> = {
  Active:   'bg-emerald-50 text-emerald-700 border-emerald-200',
  Draft:    'bg-yellow-50 text-yellow-700 border-yellow-200',
  Archived: 'bg-bg-muted text-text-secondary border-border-default',
};

const INPUT_CLASS =
  'w-full rounded-md border border-border-default bg-bg-white px-3 py-2 text-[15px] text-text-primary placeholder:text-text-tertiary focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary';

// ── Edit modal ─────────────────────────────────────────────────────────────────
function EditProjectModal({
  project,
  onClose,
  onSaved,
}: {
  project: ProjectDetail;
  onClose: () => void;
  onSaved: (updated: ProjectDetail) => void;
}) {
  const [projectName, setProjectName] = useState(project.project_name);
  const [description, setDescription] = useState(project.description ?? '');
  const [client, setClient] = useState(project.client ?? '');
  const [status, setStatus] = useState(project.status ?? 'Draft');
  const [startDate, setStartDate] = useState(project.project_start_date?.slice(0, 10) ?? '');
  const [endDate, setEndDate] = useState(project.project_end_date?.slice(0, 10) ?? '');
  const [isSaving, setIsSaving] = useState(false);

  function handleSave() {
    if (!projectName.trim()) return;
    setIsSaving(true);
    setTimeout(() => {
      onSaved({
        ...project,
        project_name: projectName.trim(),
        description: description.trim() || null,
        client: client.trim() || null,
        status,
        project_start_date: startDate ? `${startDate}T00:00:00Z` : null,
        project_end_date: endDate ? `${endDate}T00:00:00Z` : null,
        updated_at: new Date().toISOString(),
      });
      setIsSaving(false);
    }, 300);
  }

  return (
    <div
      className="fixed inset-0 flex items-center justify-center"
      style={{ zIndex: 'var(--z-modal, 1000)', background: 'rgba(0,0,0,0.4)' }}
    >
      <div className="relative w-full max-w-lg rounded-xl border border-border-default bg-bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-border-default px-6 py-4">
          <h2 className="text-[18px] font-semibold text-text-primary">Edit Project</h2>
          <button
            onClick={onClose}
            className="flex size-8 items-center justify-center rounded text-text-secondary hover:bg-bg-muted transition-colors"
          >
            <MdClose size={18} />
          </button>
        </div>
        <div className="flex flex-col gap-4 overflow-y-auto px-6 py-5" style={{ maxHeight: '70vh' }}>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-text-primary">
              Project Name <span className="text-red-500">*</span>
            </label>
            <input type="text" className={INPUT_CLASS} value={projectName}
              onChange={(e) => setProjectName(e.target.value)} />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-text-primary">Description</label>
            <textarea className={`${INPUT_CLASS} resize-none`} rows={3} value={description}
              onChange={(e) => setDescription(e.target.value)} />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-text-primary">Client</label>
            <input type="text" className={INPUT_CLASS} value={client}
              onChange={(e) => setClient(e.target.value)} />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-text-primary">Status</label>
            <select className={INPUT_CLASS} value={status} onChange={(e) => setStatus(e.target.value)}>
              {['Draft', 'Active', 'Archived'].map((s) => <option key={s}>{s}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-text-primary">Start Date</label>
              <input type="date" className={INPUT_CLASS} value={startDate}
                onChange={(e) => setStartDate(e.target.value)} />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-text-primary">End Date</label>
              <input type="date" className={INPUT_CLASS} value={endDate}
                onChange={(e) => setEndDate(e.target.value)} />
            </div>
          </div>
        </div>
        <div className="flex items-center justify-end gap-3 border-t border-border-default px-6 py-4">
          <button
            type="button" onClick={onClose}
            className="rounded-lg border border-border-default px-4 py-2 text-sm font-medium text-text-primary transition-colors hover:bg-bg-muted"
          >
            Cancel
          </button>
          <button
            type="button" onClick={handleSave} disabled={isSaving || !projectName.trim()}
            className="rounded-lg px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-60"
            style={{ background: 'var(--gradient-reinvent)' }}
          >
            {isSaving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Section label ──────────────────────────────────────────────────────────────
function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="mb-1 text-xs font-medium uppercase tracking-wide text-text-secondary">
      {children}
    </p>
  );
}

function InfoValue({ children }: { children: React.ReactNode }) {
  return <p className="text-[15px] text-text-primary">{children}</p>;
}

// ── Main component ─────────────────────────────────────────────────────────────
interface Props {
  projectId: string;
  onBack: () => void;
}

export default function CpProjectDetailPage({ projectId, onBack }: Props) {
  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'team'>('overview');
  const [showEditModal, setShowEditModal] = useState(false);

  useEffect(() => {
    // Load from mock — replace with real API call later
    const detail = MOCK_CP_PROJECT_DETAILS[projectId] ?? null;
    setProject(detail);
    setActiveTab('overview');
  }, [projectId]);

  if (!project) {
    return (
      <div className="flex flex-col h-full items-center justify-center">
        <p className="text-text-secondary text-sm">Project not found.</p>
        <button
          onClick={onBack}
          className="mt-4 flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
        >
          <RiArrowLeftLine size={16} /> Back to Projects
        </button>
      </div>
    );
  }

  const statusStyle = STATUS_STYLES[project.status ?? ''] ?? STATUS_STYLES['Draft'];

  return (
    <>
      <div className="flex flex-col h-full overflow-hidden">
        {/* Top bar */}
        <div className="flex items-center justify-between border-b border-border-default px-8 py-4 flex-shrink-0">
          <div className="flex items-center gap-3">
            <button
              onClick={onBack}
              className="flex items-center gap-1.5 text-sm font-medium text-text-secondary hover:text-text-primary transition-colors"
            >
              <RiArrowLeftLine size={16} />
              <span>Projects</span>
            </button>
            <span className="text-text-secondary">/</span>
            <span className="text-sm font-medium text-text-primary truncate max-w-[300px]">
              {project.project_name}
            </span>
          </div>
          <button
            onClick={() => setShowEditModal(true)}
            className="flex items-center gap-1.5 rounded-lg border border-border-default px-3 py-1.5 text-sm font-medium text-text-primary transition-colors hover:bg-bg-muted"
          >
            <RiEditLine size={15} />
            Edit
          </button>
        </div>

        {/* Hero */}
        <div className="border-b border-border-default px-8 py-6 flex-shrink-0">
          <div className="flex items-start gap-4">
            <div className="flex size-12 flex-shrink-0 items-center justify-center rounded-lg bg-bg-muted">
              <img src={FolderOpenIcon} className="w-6 h-6" alt="project" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-3 mb-1">
                <h1 className="text-[22px] font-medium text-text-primary truncate">
                  {project.project_name}
                </h1>
                <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-medium ${statusStyle}`}>
                  {project.status}
                </span>
              </div>
              {project.client && (
                <p className="text-sm text-text-secondary">{project.client}</p>
              )}
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-8 border-b border-border-default px-8 flex-shrink-0">
          {(['overview', 'team'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`relative pb-4 pt-3 text-[15px] font-medium capitalize transition-colors ${
                activeTab === tab ? 'text-text-primary' : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              {tab === 'overview' ? 'Overview' : 'Team & Access'}
              {activeTab === tab && (
                <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary" />
              )}
            </button>
          ))}
        </div>

        {/* Tab content */}
        <div className="flex-1 overflow-y-auto px-8 py-6">
          {activeTab === 'overview' && (
            <div className="max-w-3xl flex flex-col gap-8">
              {/* Description */}
              <div>
                <SectionLabel>Description</SectionLabel>
                <InfoValue>{project.description || '—'}</InfoValue>
              </div>

              {/* Key info grid */}
              <div className="grid grid-cols-2 gap-x-10 gap-y-6 sm:grid-cols-3">
                <div>
                  <SectionLabel>Project Type</SectionLabel>
                  <InfoValue>{project.project_type || '—'}</InfoValue>
                </div>
                <div>
                  <SectionLabel>Industry</SectionLabel>
                  <InfoValue>{project.industry.length > 0 ? project.industry.join(', ') : '—'}</InfoValue>
                </div>
                <div>
                  <SectionLabel>Agent Policy</SectionLabel>
                  <InfoValue>{project.agent_selection_policy || '—'}</InfoValue>
                </div>
                <div>
                  <SectionLabel>Start Date</SectionLabel>
                  <div className="flex items-center gap-1.5">
                    <img src={CalendarIcon} className="w-3.5 h-3.5" alt="calendar" />
                    <InfoValue>{formatDate(project.project_start_date)}</InfoValue>
                  </div>
                </div>
                <div>
                  <SectionLabel>End Date</SectionLabel>
                  <div className="flex items-center gap-1.5">
                    <img src={CalendarIcon} className="w-3.5 h-3.5" alt="calendar" />
                    <InfoValue>{formatDate(project.project_end_date)}</InfoValue>
                  </div>
                </div>
                <div>
                  <SectionLabel>Last Updated</SectionLabel>
                  <InfoValue>{formatDate(project.updated_at)}</InfoValue>
                </div>
              </div>

              {/* AI Models */}
              <div>
                <SectionLabel>Approved AI Models</SectionLabel>
                {project.models.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {project.models.map((m) => (
                      <span
                        key={m}
                        className="rounded-full border border-border-default bg-bg-muted px-3 py-1 text-[13px] font-medium text-text-primary"
                      >
                        {m}
                      </span>
                    ))}
                  </div>
                ) : (
                  <InfoValue>—</InfoValue>
                )}
              </div>

              {/* Context items */}
              {project.context.length > 0 && (
                <div>
                  <SectionLabel>Context Items</SectionLabel>
                  <div className="mt-2 flex flex-col gap-2">
                    {project.context.map((ctx, i) => (
                      <div
                        key={i}
                        className="rounded-lg border border-border-default bg-bg-default px-4 py-3"
                      >
                        <p className="text-sm font-medium text-text-primary">{ctx.title}</p>
                        <p className="mt-0.5 text-xs text-text-secondary">{ctx.description}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* ITSM config */}
              {project.external_config?.itsm?.github_url && (
                <div>
                  <SectionLabel>ITSM Configuration</SectionLabel>
                  <div className="mt-2 rounded-lg border border-border-default bg-bg-default px-4 py-3 flex flex-col gap-1">
                    <div className="flex items-center gap-2 text-sm">
                      <span className="text-text-secondary w-24 flex-shrink-0">GitHub URL</span>
                      <span className="text-text-primary font-mono text-xs">
                        {project.external_config.itsm.github_url}
                      </span>
                    </div>
                    {project.external_config.itsm.github_branch && (
                      <div className="flex items-center gap-2 text-sm">
                        <span className="text-text-secondary w-24 flex-shrink-0">Branch</span>
                        <span className="text-text-primary font-mono text-xs">
                          {project.external_config.itsm.github_branch}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'team' && (
            <div className="max-w-2xl">
              <div className="mb-4 flex items-center justify-between">
                <SectionLabel>Team Members ({project.team_members.length})</SectionLabel>
              </div>
              {project.team_members.length === 0 ? (
                <p className="text-sm text-text-secondary">No team members assigned yet.</p>
              ) : (
                <div className="flex flex-col gap-2">
                  {project.team_members.map((member, index) => (
                    <div
                      key={member.id}
                      className="flex items-center gap-4 rounded-lg border border-border-default bg-bg-default px-4 py-3"
                    >
                      <div
                        className={`flex size-9 flex-shrink-0 items-center justify-center rounded-full ${getAvatarColor(index)}`}
                      >
                        <span className="text-sm font-medium text-slate-800">
                          {member.first_name.charAt(0).toUpperCase()}
                        </span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-text-primary">
                          {member.first_name} {member.last_name}
                        </p>
                        {member.email && (
                          <p className="text-xs text-text-secondary truncate">{member.email}</p>
                        )}
                      </div>
                      <span className="shrink-0 rounded-full border border-border-default bg-bg-muted px-2.5 py-0.5 text-xs text-text-secondary">
                        {member.role}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {showEditModal && (
        <EditProjectModal
          project={project}
          onClose={() => setShowEditModal(false)}
          onSaved={(updated) => {
            setProject(updated);
            setShowEditModal(false);
          }}
        />
      )}
    </>
  );
}
