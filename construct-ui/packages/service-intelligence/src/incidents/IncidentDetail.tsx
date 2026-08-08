import React from 'react';
import {
  AlertTriangleIcon,
  BookmarkIcon,
  BotIcon,
  ChatIcon,
  ClipboardIcon,
  SparklesIcon,
  UsersIcon,
} from '@riai/canvas-ui';
import { CHANGES, RUNBOOKS, statusDot, statusTone, type Status, type Ticket } from '../../mock/data';
import type { Persona } from './IncidentsTable';

interface Props {
  ticket: Ticket;
  onBack: () => void;
  persona?: Persona;
}

type SectionId = 'details' | 'activity' | 'rootCause' | 'remediation' | 'communication' | 'changeLinks' | 'updateStatus';

const SECTION_META: Record<SectionId, { label: string; subtitle: string }> = {
  details: {
    label: 'Dashboard',
    subtitle: '60-second AI brief plus ticket essentials at a glance.',
  },
  activity: {
    label: 'Activity log',
    subtitle: 'Chronological record of every change, comment and AI action.',
  },
  rootCause: {
    label: 'Root cause',
    subtitle: 'AI hypothesis with supporting evidence and signal weighting.',
  },
  remediation: {
    label: 'Remediation',
    subtitle: 'Suggested next actions, rollback notes and runbook guidance.',
  },
  communication: {
    label: 'Communication',
    subtitle: 'Stakeholder updates, escalation contacts and bridge actions.',
  },
  changeLinks: {
    label: 'Change links',
    subtitle: 'Potentially related changes and reusable runbook history.',
  },
  updateStatus: {
    label: 'Update status',
    subtitle: 'Capture the next state, work note and closure readiness.',
  },
};

const TEAL = 'var(--color-brand-teal, #1a9d8f)';

const buildNav = (persona?: Persona) => {
  const items: Array<{ key: SectionId; label: string }> = [
    { key: 'details', label: 'Dashboard' },
    { key: 'activity', label: 'Activity log' },
    { key: 'rootCause', label: 'Root cause' },
    { key: 'remediation', label: 'Remediation' },
    { key: 'communication', label: 'Communication' },
    { key: 'changeLinks', label: 'Change links' },
    { key: 'updateStatus', label: persona === 'Manager' ? 'Approve / close' : 'Update status' },
  ];

  return [
    { label: 'Ticket', items: items.slice(0, 2) },
    { label: 'AI Assist', items: items.slice(2, 4) },
    { label: 'Manage', items: items.slice(4) },
  ];
};

const confChip = (conf: number) => {
  if (conf >= 85) return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  if (conf >= 70) return 'bg-amber-50 text-amber-700 border-amber-200';
  return 'bg-rose-50 text-rose-700 border-rose-200';
};

const priorityImpactUrgency = (severity: Ticket['severity']) => {
  switch (severity) {
    case 'P1':
      return { priority: '1 - Critical', impact: '1 - High', urgency: '1 - High' };
    case 'P2':
      return { priority: '2 - High', impact: '2 - Medium', urgency: '1 - High' };
    case 'P3':
      return { priority: '3 - Moderate', impact: '3 - Low', urgency: '2 - Medium' };
    default:
      return { priority: '4 - Low', impact: '3 - Low', urgency: '3 - Low' };
  }
};

const Card = ({ children, className = '' }: { children: React.ReactNode; className?: string }) => (
  <section className={`rounded-xl border border-border bg-card p-4 ${className}`}>{children}</section>
);

const Field = ({ label, value }: { label: React.ReactNode; value: React.ReactNode }) => (
  <div className="min-w-0">
    <div className="mb-1 text-[11px] font-medium text-muted-foreground">{label}</div>
    <div className="text-[13px] text-foreground">{value}</div>
  </div>
);

const Eyebrow = ({ children, icon }: { children: React.ReactNode; icon?: React.ReactNode }) => (
  <div className="mb-3 flex items-center gap-2">
    {icon}
    <h3 className="text-[13px] font-medium text-foreground">{children}</h3>
  </div>
);

const IncidentDetail: React.FC<Props> = ({ ticket, onBack, persona = 'Service engineer' }) => {
  const [section, setSection] = React.useState<SectionId>('details');
  const [draftStatus, setDraftStatus] = React.useState<Status>(ticket.status);
  const [workNote, setWorkNote] = React.useState(
    `AI-drafted: Investigated ${ticket.app} / ${ticket.appSub} (${ticket.id}). Root cause: ${ticket.detail.summary} Applied fix: ${ticket.detail.suggestedFix}. Verification pending engineer confirmation.`,
  );

  React.useEffect(() => {
    setSection('details');
    setDraftStatus(ticket.status);
    setWorkNote(
      `AI-drafted: Investigated ${ticket.app} / ${ticket.appSub} (${ticket.id}). Root cause: ${ticket.detail.summary} Applied fix: ${ticket.detail.suggestedFix}. Verification pending engineer confirmation.`,
    );
  }, [ticket]);

  const navGroups = React.useMemo(() => buildNav(persona), [persona]);
  const flatNav = React.useMemo(() => navGroups.flatMap((group) => group.items), [navGroups]);
  const currentIdx = Math.max(0, flatNav.findIndex((item) => item.key === section));
  const currentMeta = SECTION_META[section];
  const confidence = Math.round(ticket.confidence * 100);
  const severityMeta = priorityImpactUrgency(ticket.severity);
  const linkedChanges = CHANGES.filter((change) => (ticket.linkedChanges ?? []).includes(change.id));
  const matchingRunbook =
    RUNBOOKS.find((runbook) => runbook.generatedFrom?.includes(ticket.id)) ??
    RUNBOOKS.find((runbook) => runbook.application === ticket.app) ??
    RUNBOOKS.find((runbook) => runbook.domain === ticket.domain);
  const remediationSteps = ticket.detail.suggestedFix
    .split(/[.;]\s+/)
    .map((step) => step.trim())
    .filter(Boolean);
  const readiness = Math.min(100, Math.round(confidence * 0.55 + (section === 'updateStatus' ? 20 : 0) + (ticket.status === 'Resolved' || ticket.status === 'Closed' ? 25 : 0)));
  const statusOptions: Status[] = [
    'New',
    'Assigned',
    'In progress',
    'On hold',
    'Pending — vendor',
    'Pending — change',
    'SLA breached',
    'Awaiting user',
    'Resolved',
    'Closed',
  ];

  return (
    <div className="si-incident-detail relative -mx-6 -my-4 min-h-[calc(100vh-12rem)]">
      <div className="pointer-events-none absolute right-0 top-0 h-[420px] w-[600px] opacity-60" style={{ background: 'radial-gradient(60% 60% at 70% 30%, hsla(175, 60%, 88%, 0.55) 0%, hsla(38, 80%, 90%, 0.18) 45%, transparent 75%)' }} />

      <div className="relative flex">
        <aside className="si-incident-detail-sidebar flex w-[208px] shrink-0 flex-col self-stretch backdrop-blur-sm">
          <div className="px-4 pb-4 pt-6">
            <button onClick={onBack} className="mb-3 inline-flex items-center gap-1.5 text-[12px] text-muted-foreground transition-colors hover:text-foreground">
              <span aria-hidden>{'←'}</span>
              Back to incidents
            </button>
            <div className="text-[10px] font-medium uppercase tracking-[0.18em] text-muted-foreground">Incident</div>
            <div className="mt-1 truncate text-[14px] font-medium text-foreground">{ticket.id}</div>
          </div>

          <nav className="flex-1 space-y-5 overflow-y-auto px-2 pb-6">
            {navGroups.map((group) => (
              <div key={group.label}>
                <div className="mb-2 px-2 text-[10px] font-medium uppercase tracking-[0.18em] text-muted-foreground">{group.label}</div>
                <div className="flex flex-col gap-0.5">
                  {group.items.map((item) => {
                    const isActive = section === item.key;
                    return (
                      <button
                        key={item.key}
                        onClick={() => setSection(item.key)}
                        className={`si-incident-detail-nav-button flex h-10 items-center gap-2 rounded-lg border px-2.5 text-left transition-all ${
                          isActive ? 'is-active shadow-sm' : 'border-transparent hover:bg-muted/40'
                        }`}
                      >
                        <span className={`inline-flex h-2 w-2 shrink-0 rounded-full ${isActive ? 'bg-teal-500' : 'bg-slate-300'}`} />
                        <span className={`truncate text-[13px] ${isActive ? 'font-medium text-foreground' : 'text-muted-foreground'}`}>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>

          <div className="mt-auto p-4">
            <div className="rounded-xl border border-[color-mix(in_srgb,var(--color-brand-teal,#1a9d8f)_35%,white)] bg-[color-mix(in_srgb,var(--color-brand-teal,#1a9d8f)_12%,white)] p-4">
              <div className="mb-2 text-[10px] font-medium uppercase tracking-[0.14em] text-teal-700">Resolution readiness</div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white">
                <div className="h-full rounded-full" style={{ width: `${Math.max(readiness, 6)}%`, background: 'var(--gradient-login, var(--color-brand-teal, #1a9d8f))' }} />
              </div>
              <div className="mt-2 text-[11px] text-teal-700/80">{readiness}% complete</div>
            </div>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="si-incident-detail-header flex h-14 shrink-0 items-center justify-between px-8 backdrop-blur">
            <div className="truncate text-[13px] text-muted-foreground">
              Intelligent Service Platform <span className="mx-2 text-slate-300">/</span>
              Incidents <span className="mx-2 text-slate-300">/</span>
              <span className="font-medium text-foreground">{ticket.id} - {ticket.title}</span>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-3 text-[12px] text-foreground transition-colors hover:bg-muted/40">
                Save
              </button>
              <button className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--color-brand-teal,#1a9d8f)] px-3 text-[12px] text-white shadow-sm">
                Resolve
              </button>
            </div>
          </header>

          <div className="flex items-start justify-between gap-6 px-10 pb-1 pt-8 shrink-0">
            <div className="text-[13px] text-muted-foreground">
              {ticket.id} <span className="mx-1.5 text-slate-300">/</span> <span className="text-foreground">{currentMeta.label}</span>
            </div>
            <div className="shrink-0 text-[12px] text-muted-foreground">Section {currentIdx + 1} of {flatNav.length}</div>
          </div>

          <div className="flex-1 overflow-y-auto">
            <div className="mx-auto max-w-[960px] px-10 pb-24 pt-4">
              <div className="mb-8 flex items-end justify-between gap-6">
                <div>
                  <div className="mb-2 text-[24px] font-medium leading-tight text-foreground">{ticket.title}</div>
                  <h1 className="text-[22px] font-medium leading-tight text-foreground">{currentMeta.label}</h1>
                  <p className="mt-1.5 text-[13px] text-muted-foreground">{currentMeta.subtitle}</p>
                </div>
                <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] ${confChip(confidence)}`}>
                  <SparklesIcon size={12} /> {confidence}% confidence
                </span>
              </div>

              {section === 'details' && (
                <>
                  <Card>
                    <Eyebrow icon={<SparklesIcon size={14} className="text-teal-600" />}>AI incident brief</Eyebrow>
                    <p className="text-[14px] leading-relaxed text-foreground">{ticket.aiFinding}</p>
                    <div className="mt-3 flex flex-wrap items-center gap-2 text-[12px] text-muted-foreground">
                      <span>{ticket.id}</span>
                      <span>·</span>
                      <span>{ticket.severity}</span>
                      <span>·</span>
                      <span>{ticket.status}</span>
                      <span>·</span>
                      <span>{ticket.app}</span>
                      <span>·</span>
                      <span>Opened {ticket.raisedAt}</span>
                    </div>
                  </Card>

                  <Card className="mt-4">
                    <Eyebrow icon={<UsersIcon size={14} className="text-teal-600" />}>Context</Eyebrow>
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                      <Field label="Assignment group" value={ticket.assignmentGroup ?? ticket.ownerRole} />
                      <Field label="Assignee" value={ticket.owner} />
                      <Field label="Business service" value={ticket.businessService ?? ticket.appSub} />
                      <Field label="Affected users" value={ticket.affectedUsers ?? '~50 users'} />
                      <Field label="Linked change" value={ticket.linkedChanges?.[0] ?? '—'} />
                      <Field label="First reported" value={ticket.raisedAt} />
                    </div>
                  </Card>

                  <Card className="mt-4">
                    <Eyebrow icon={<ClipboardIcon size={14} className="text-teal-600" />}>Description</Eyebrow>
                    <p className="text-[13px] leading-relaxed text-foreground">{ticket.detail.summary}</p>
                  </Card>

                  <Card className="mt-4">
                    <Eyebrow icon={<AlertTriangleIcon size={14} className="text-teal-600" />}>Classification</Eyebrow>
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                      <Field label="Type" value={ticket.ticketType ?? ticket.domain} />
                      <Field label="Priority" value={severityMeta.priority} />
                      <Field label="Impact" value={severityMeta.impact} />
                      <Field label="Urgency" value={severityMeta.urgency} />
                      <Field label="Category" value={ticket.category ?? 'Application'} />
                      <Field label="Configuration item" value={ticket.configurationItem ?? `${ticket.app} ${ticket.appSub}`} />
                    </div>
                  </Card>
                </>
              )}

              {section === 'activity' && (
                <Card>
                  <Eyebrow icon={<ClipboardIcon size={14} className="text-teal-600" />}>Timeline</Eyebrow>
                  <ol className="relative space-y-5 border-l border-border pl-5">
                    {ticket.detail.timeline.map((entry, index) => (
                      <li key={`${entry.ts}-${index}`} className="relative">
                        <span className="absolute -left-[26px] top-1.5 h-2 w-2 rounded-full" style={{ background: TEAL }} />
                        <div className="flex items-center gap-2 text-[12px] text-muted-foreground">
                          <span>{entry.ts}</span>
                          <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-foreground">{entry.kind ?? 'System'}</span>
                        </div>
                        <div className="mt-1 text-[13px] text-foreground">
                          <span className="font-medium">{entry.author ?? 'System'}</span>
                          {(entry.team || entry.level) && <span className="text-muted-foreground"> · {entry.team}{entry.level ? ` · ${entry.level}` : ''}</span>}
                          {' — '}
                          {entry.text}
                        </div>
                      </li>
                    ))}
                  </ol>
                </Card>
              )}

              {section === 'rootCause' && (
                <>
                  <Card>
                    <Eyebrow icon={<BotIcon size={14} className="text-teal-600" />}>Hypothesis</Eyebrow>
                    <p className="text-[13px] leading-relaxed text-foreground">{ticket.detail.rootCause}</p>
                  </Card>
                  <Card className="mt-4">
                    <Eyebrow icon={<SparklesIcon size={14} className="text-teal-600" />}>Evidence</Eyebrow>
                    <ul className="space-y-2">
                      {ticket.detail.symptoms.map((symptom) => (
                        <li key={symptom} className="flex gap-2 text-[13px] text-foreground">
                          <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-muted-foreground" />
                          <span>{symptom}</span>
                        </li>
                      ))}
                    </ul>
                  </Card>
                </>
              )}

              {section === 'remediation' && (
                <>
                  <Card>
                    <Eyebrow icon={<BookmarkIcon size={14} className="text-teal-600" />}>Remediation plan</Eyebrow>
                    <div className="space-y-3">
                      {remediationSteps.map((step, index) => (
                        <div key={step} className="rounded-md border border-border bg-muted/10 p-3">
                          <div className="text-[12px] font-medium text-foreground">Step {index + 1}</div>
                          <div className="mt-1 text-[13px] text-foreground">{step}</div>
                        </div>
                      ))}
                    </div>
                  </Card>
                  {matchingRunbook && (
                    <Card className="mt-4">
                      <Eyebrow icon={<BookmarkIcon size={14} className="text-teal-600" />}>Matched runbook</Eyebrow>
                      <div className="rounded-md border border-border bg-muted/20 p-3">
                        <div className="text-[13px] text-foreground">{matchingRunbook.title}</div>
                        <div className="mt-1 text-[11px] text-muted-foreground">Used {matchingRunbook.used}x · {matchingRunbook.successRate}% success · {matchingRunbook.fixTime}</div>
                      </div>
                    </Card>
                  )}
                </>
              )}

              {section === 'communication' && (
                <>
                  <Card>
                    <Eyebrow icon={<ChatIcon size={14} className="text-teal-600" />}>Stakeholder update</Eyebrow>
                    <div className="rounded-md border border-amber-200 bg-amber-50/60 p-3">
                      <div className="flex items-center gap-2 text-[13px] text-foreground">
                        <AlertTriangleIcon size={14} className="text-amber-600" />
                        Stakeholder update recommended — SLA window {ticket.sla}
                      </div>
                    </div>
                    <div className="mt-4 space-y-2">
                      <div className="rounded-md border border-border p-3 text-[12px] text-muted-foreground">
                        Affected users: {ticket.affectedUsers ?? '~50 users'} · Communication channel: {ticket.channel ?? 'Automated alert'}
                      </div>
                      <div className="rounded-md border border-border p-3 text-[12px] text-foreground">
                        {ticket.id} ({ticket.severity}) on {ticket.app}. Current hypothesis: {ticket.aiFinding}. Next update in 30 minutes.
                      </div>
                    </div>
                  </Card>
                </>
              )}

              {section === 'changeLinks' && (
                <>
                  <Card>
                    <Eyebrow icon={<BookmarkIcon size={14} className="text-teal-600" />}>Linked changes</Eyebrow>
                    {linkedChanges.length === 0 ? (
                      <div className="text-[12px] text-muted-foreground">No changes linked to this incident.</div>
                    ) : (
                      <div className="space-y-2">
                        {linkedChanges.map((change) => (
                          <div key={change.id} className="flex items-center gap-3 rounded-md border border-border px-3 py-2">
                            <span className="text-[12px] font-mono text-teal-600">{change.id}</span>
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-[13px] text-foreground">{change.title}</div>
                              <div className="text-[11px] text-muted-foreground">{change.scheduledDate} · {change.scheduledTime} · {change.deployer}</div>
                            </div>
                            <span className="text-[11px] text-muted-foreground">Possible correlation</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </Card>
                </>
              )}

              {section === 'updateStatus' && (
                <>
                  <Card>
                    <Eyebrow icon={<ClipboardIcon size={14} className="text-teal-600" />}>Set new state</Eyebrow>
                    <div className="mb-4 grid grid-cols-1 gap-2 md:grid-cols-2">
                      {statusOptions.map((status) => (
                        <label key={status} className="flex cursor-pointer items-center gap-2 rounded-md border border-border px-2.5 py-1.5 text-[12px] text-foreground">
                          <input
                            type="radio"
                            name="status"
                            checked={draftStatus === status}
                            onChange={() => setDraftStatus(status)}
                            className="accent-teal-500"
                          />
                          <span className={`inline-flex items-center gap-1.5 rounded border px-1.5 py-0.5 text-[10px] ${statusTone(status)}`}>
                            <span className={`h-1 w-1 rounded-full ${statusDot(status)}`} />
                            {status}
                          </span>
                        </label>
                      ))}
                    </div>
                    <div className="mb-1.5 text-[12px] font-medium text-foreground">AI-drafted work note</div>
                    <textarea
                      value={workNote}
                      onChange={(event) => setWorkNote(event.target.value)}
                      className="min-h-[96px] w-full rounded-md border border-border bg-background px-3 py-2 text-[13px] text-foreground"
                    />
                    <div className="mt-3 flex items-center justify-between gap-3">
                      <div className="text-[11px] text-muted-foreground">Review before applying the update to the incident record.</div>
                      <button className="h-8 rounded-lg bg-[var(--color-brand-teal,#1a9d8f)] px-3 text-[12px] text-white shadow-sm">Accept and update</button>
                    </div>
                  </Card>
                </>
              )}
            </div>
          </div>

          <footer className="si-incident-detail-footer flex h-[64px] shrink-0 items-center justify-between px-10 backdrop-blur-md">
            <button
              onClick={() => currentIdx > 0 && setSection(flatNav[currentIdx - 1].key)}
              disabled={currentIdx === 0}
              className="text-[12px] font-medium text-muted-foreground transition-colors hover:text-foreground disabled:opacity-40"
            >
              {'← Previous section'}
            </button>
            <div className="flex items-center gap-3">
              <button className="h-9 rounded-lg border border-border px-5 text-[12px] text-foreground transition-colors hover:bg-muted/40">Save notes</button>
              <button
                onClick={() => currentIdx < flatNav.length - 1 && setSection(flatNav[currentIdx + 1].key)}
                disabled={currentIdx >= flatNav.length - 1}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--color-brand-teal,#1a9d8f)] px-6 text-[12px] text-white shadow-lg disabled:opacity-50"
              >
                {'Next section →'}
              </button>
            </div>
          </footer>
        </div>
      </div>
    </div>
  );
};

export default IncidentDetail;