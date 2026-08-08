import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangleIcon,
  ArchiveIcon,
  BookmarkIcon,
  BotIcon,
  ChatIcon,
  ChevronDownIcon,
  DoubleChevronLeftIcon,
  SettingsRefreshIcon,
  Sliders04Icon,
  SparklesIcon,
  UsersIcon,
  useToast,
} from '@riai/canvas-ui';
import {
  AGENT_AUTONOMY_DESCRIPTIONS,
  AGENT_AUTONOMY_LABELS,
  LIVE_STATUSES,
  TICKETS,
  domainTone,
  severityTone,
  statusDot,
  statusTone,
  type AgentAutonomy,
  type Domain,
  type Severity,
  type Status,
  type Ticket,
  type TicketCategory,
  type TicketSource,
  type TicketType5,
} from '../../mock/data';
import './IncidentsTable.css';

export type Persona = 'Service engineer' | 'Manager' | 'Admin';

interface Props {
  onOpen?: (ticket: Ticket) => void;
  persona?: Persona;
  initialPriorityFilter?: Severity[];
  initialLiveScope?: LiveScope;
  tickets?: Ticket[];
  title?: string;
  hideNewIncident?: boolean;
}

type SubTab = 'Live' | 'Completed';
type LiveScope = 'My tickets' | 'All team' | 'Unassigned';
type SortKey = 'sla' | 'confidence' | 'raised' | 'none';
type ColKey =
  | 'expand'
  | 'check'
  | 'summary'
  | 'priority'
  | 'status'
  | 'owner'
  | 'sla'
  | 'raised'
  | 'app'
  | 'confidence'
  | 'autonomy'
  | 'type'
  | 'source'
  | 'actions';

interface ColDef {
  key: ColKey;
  label: string;
  width: string;
}

const ALL_TYPES: TicketType5[] = ['AMS', 'IMS', 'Service Desk', 'EUC', 'Cross'];
const ALL_CATEGORIES: TicketCategory[] = ['Incident', 'Service Request', 'EUC'];
const ALL_PRIORITIES: Severity[] = ['P1', 'P2', 'P3', 'P4'];
const ALL_STATUSES: Status[] = [
  'New',
  'Assigned',
  'In progress',
  'On hold',
  'Pending — vendor',
  'Pending — change',
  'SLA breached',
  'Awaiting user',
  'AI plan ready',
  'Resolved',
  'Closed',
];

const REASSIGN_TEAM = [
  { name: 'Amira Hassan', role: 'L3 · SAP GxP', load: 90 },
  { name: 'Diego Marin', role: 'L2 · Oracle', load: 92 },
  { name: 'Priya Shah', role: 'L3 · Integrations', load: 54 },
  { name: 'Tomasz Kowal', role: 'L2 · Infra', load: 81 },
  { name: 'Lina Park', role: 'L1 · Triage', load: 95 },
  { name: 'Rajan Mehta', role: 'L3 · App', load: 62 },
];

const STATUS_COLORS: Record<string, string> = {
  New: 'var(--color-brand-teal, #1a9d8f)',
  Assigned: 'var(--color-info, #6366f1)',
  'In progress': 'var(--color-brand-teal, #1a9d8f)',
  'On hold': 'var(--color-text-tertiary, #64748b)',
  'Pending — vendor': 'var(--color-warning, #a16207)',
  'Pending — change': 'var(--color-warning, #a16207)',
  'SLA breached': 'var(--color-danger, #dc2626)',
  'Awaiting user': 'var(--color-warning, #a16207)',
  'AI plan ready': 'var(--color-brand-teal, #1a9d8f)',
  Resolved: 'var(--color-success, #16a34a)',
  Closed: 'var(--color-text-tertiary, #64748b)',
};

const PRIORITY_COLORS: Record<Severity, string> = {
  P1: 'var(--color-danger, #dc2626)',
  P2: 'var(--color-warning, #f59e0b)',
  P3: 'var(--color-info, #0ea5e9)',
  P4: 'var(--color-text-tertiary, #64748b)',
};

const typeTone = (value: TicketType5) => {
  switch (value) {
    case 'AMS':
      return 'bg-sky-50 text-sky-700 border-sky-200';
    case 'IMS':
      return 'bg-violet-50 text-violet-700 border-violet-200';
    case 'Service Desk':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'EUC':
      return 'bg-teal-50 text-teal-700 border-teal-200';
    case 'Cross':
      return 'bg-indigo-50 text-indigo-700 border-indigo-200';
  }
};

const autonomyTone = (value: AgentAutonomy) => {
  switch (value) {
    case 'T1':
      return 'bg-slate-50 text-slate-700 border-slate-200';
    case 'T2':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'T3':
      return 'bg-teal-50 text-teal-700 border-teal-200';
    case 'T4':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  }
};

function SourceBadge({ source }: { source?: TicketSource }): React.JSX.Element {
  if (!source) return <span className="text-[11px] text-muted-foreground">—</span>;

  const tone =
    source === 'Reinvention.AI'
      ? 'bg-teal-50 text-teal-700 border-teal-200'
      : source === 'AIOps'
      ? 'bg-violet-50 text-violet-700 border-violet-200'
      : 'bg-slate-50 text-slate-700 border-slate-200';

  const Icon = source === 'Reinvention.AI' ? BotIcon : source === 'AIOps' ? AlertTriangleIcon : ChatIcon;
  const label = source === 'Reinvention.AI' ? 'Rein.AI' : source;
  const title =
    source === 'ITSM'
      ? 'Human-raised via ITSM portal'
      : source === 'AIOps'
      ? 'Auto-created by AIOps monitoring'
      : 'AI-predicted before users reported';

  return (
    <span title={title} className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] ${tone}`}>
      <Icon size={10} />
      {label}
    </span>
  );
}

function SlaCountdown({ initialMinutes }: { initialMinutes: number }): React.JSX.Element {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);

  const minutes = Math.round(initialMinutes - (Date.now() - now) / 60000);
  const abs = Math.abs(minutes);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  const text = `${minutes < 0 ? '-' : ''}${h}h ${m.toString().padStart(2, '0')}m`;
  const cls = minutes < 0 ? 'text-rose-600' : minutes < 120 ? 'text-amber-600' : 'text-emerald-600';
  return <span className={`text-[12px] font-medium ${cls}`}>{text}</span>;
}

function AiConfidenceBadge({ confidence }: { confidence: number }): React.JSX.Element {
  const tone = confidence >= 85 ? 'text-emerald-600' : confidence >= 70 ? 'text-amber-600' : 'text-rose-600';
  return (
    <div className="inline-flex items-center gap-1.5">
      <SparklesIcon size={12} className={tone} />
      <span className={`text-[12px] ${tone}`}>{confidence}%</span>
    </div>
  );
}

function useViewportWidth(): number {
  const [width, setWidth] = useState(() => (typeof window !== 'undefined' ? window.innerWidth : 1400));
  useEffect(() => {
    const onResize = () => setWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return width;
}

function MultiSelectFilter({
  label,
  options,
  selected,
  onChange,
  width = 180,
  inlineLabel = false,
}: {
  label: string;
  options: Array<{ value: string; label: string; color?: string }>;
  selected: string[];
  onChange: (value: string[]) => void;
  width?: number;
  inlineLabel?: boolean;
}): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const allSelected = selected.length === 0 || selected.length === options.length;
  const display =
    selected.length === 0 || selected.length === options.length
      ? 'All'
      : selected.length <= 2
      ? options
          .filter((option) => selected.includes(option.value))
          .map((option) => option.label)
          .join(', ')
      : `${selected.length} selected`;

  useEffect(() => {
    const onDocumentClick = (event: MouseEvent) => {
      if (!containerRef.current) return;
      if (!containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', onDocumentClick);
    return () => document.removeEventListener('mousedown', onDocumentClick);
  }, []);

  const toggle = (value: string) => {
    if (selected.includes(value)) onChange(selected.filter((next) => next !== value));
    else onChange([...selected, value]);
  };

  const toggleAll = () => {
    if (allSelected) onChange(options.map((option) => option.value));
    else onChange([]);
  };

  return (
    <div className={`si-msf-wrap${open ? ' is-open' : ''}`} ref={containerRef}>
      {!inlineLabel && <span className="si-msf-label">{label}</span>}

      <button
        type="button"
        className="si-msf-trigger"
        style={{ width }}
        aria-label={`${label} filter`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="si-msf-trigger-text" title={display}>
          {inlineLabel && <span className="si-msf-inline-label">{label}: </span>}
          {display}
        </span>
        <ChevronDownIcon size={13} />
      </button>

      {open && (
        <div className="si-msf-popover" style={{ width }} role="menu" aria-label={`${label} options`}>
          <button type="button" onClick={toggleAll} className="si-msf-item">
            <span className={`si-msf-check ${selected.length === 0 ? 'is-on' : ''}`}>
              <span className="si-msf-check-fill" />
            </span>
            <span>All</span>
          </button>

          <div className="si-msf-separator" />

          <div className="si-msf-list">
            {options.map((option) => {
              const isOn = selected.includes(option.value);
              return (
                <button key={option.value} type="button" onClick={() => toggle(option.value)} className="si-msf-item">
                  <span className={`si-msf-check ${isOn ? 'is-on' : ''}`}>
                    <span className="si-msf-check-fill" />
                  </span>
                  {option.color && <span className="si-msf-dot" style={{ background: option.color }} />}
                  <span className="si-msf-item-text">{option.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function BulkActionsBar({
  selectedIds,
  onClear,
  onReassign,
  onEscalate,
  onStatusChange,
}: {
  selectedIds: string[];
  onClear: () => void;
  onReassign: (name: string) => void;
  onEscalate: () => void;
  onStatusChange: (status: Status) => void;
}): React.JSX.Element | null {
  if (selectedIds.length === 0) return null;
  return (
    <div className="si-bulk-bar">
      <span>{selectedIds.length} selected</span>
      <button onClick={() => onReassign('Rajan Mehta')}>Reassign</button>
      <button onClick={() => onStatusChange('In progress')}>Mark In progress</button>
      <button onClick={onEscalate}>Escalate</button>
      <button onClick={onClear}>Clear</button>
    </div>
  );
}

function NewIncidentForm({ onCancel }: { onCancel: () => void }): React.JSX.Element {
  return (
    <div className="si-card si-new-incident">
      <h4>New incident</h4>
      <p className="text-[12px] text-muted-foreground">This is a design placeholder for the create-incident form surface.</p>
      <button onClick={onCancel} className="si-token-button">Back to list</button>
    </div>
  );
}

function ReassignPopover({
  ticket,
  onConfirm,
}: {
  ticket: Ticket;
  onConfirm: (name: string, reason: string) => void;
}): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [reason, setReason] = useState('');

  return (
    <div className="si-reassign-wrap" onClick={(event) => event.stopPropagation()}>
      <button className="si-inline-action" onClick={() => setOpen((v) => !v)}>
        <UsersIcon size={12} /> Reassign
      </button>
      {open && (
        <div className="si-reassign-popover">
          <div className="text-[11px] text-muted-foreground">{ticket.id}</div>
          <div className="text-[12px] text-foreground mb-2">{ticket.title}</div>
          <div className="text-[11px] text-muted-foreground mb-1">Assign to</div>
          <select className="si-input" value={name} onChange={(event) => setName(event.target.value)}>
            <option value="">Select engineer…</option>
            {REASSIGN_TEAM.filter((eng) => eng.name !== ticket.owner).map((eng) => (
              <option key={eng.name} value={eng.name}>
                {eng.name} — {eng.role} ({eng.load}% load)
              </option>
            ))}
          </select>
          <div className="text-[11px] text-muted-foreground mb-1 mt-2">Reason (optional)</div>
          <textarea className="si-input si-textarea" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Audit note…" />
          <div className="si-reassign-actions">
            <button className="si-token-button si-token-button-muted" onClick={() => setOpen(false)}>
              Cancel
            </button>
            <button
              className="si-token-button"
              disabled={!name}
              onClick={() => {
                onConfirm(name, reason);
                setOpen(false);
                setName('');
                setReason('');
              }}
            >
              Confirm reassign
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

const IncidentsTable: React.FC<Props> = ({
  onOpen,
  persona = 'Service engineer',
  initialPriorityFilter,
  initialLiveScope,
  tickets,
  title = 'Incidents',
  hideNewIncident = false,
}) => {
  const sourceTickets = tickets ?? TICKETS;
  const toast = useToast();
  const [subTab, setSubTab] = useState<SubTab>('Live');
  const [mode, setMode] = useState<'list' | 'create'>('list');
  const [liveScope, setLiveScope] = useState<LiveScope>(initialLiveScope ?? 'All team');
  const [search, setSearch] = useState('');
  const [types, setTypes] = useState<TicketType5[]>([]);
  const [categories, setCategories] = useState<TicketCategory[]>([]);
  const [priorities, setPriorities] = useState<Severity[]>(initialPriorityFilter ?? []);
  const [statuses, setStatuses] = useState<Status[]>([]);
  const [apps, setApps] = useState<string[]>([]);
  const [owners, setOwners] = useState<string[]>([]);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [sortKey, setSortKey] = useState<SortKey>('sla');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [ticketState, setTicketState] = useState<Record<string, { owner?: string; status?: Status }>>({});
  const viewportWidth = useViewportWidth();

  useEffect(() => {
    setSelected({});
    setExpanded({});
  }, [subTab, liveScope]);

  const appOptions = useMemo(() => Array.from(new Set(sourceTickets.map((t) => t.app))), [sourceTickets]);
  const ownerOptions = useMemo(() => Array.from(new Set(sourceTickets.map((t) => t.owner))), [sourceTickets]);
  const liveCount = sourceTickets.filter((t) => LIVE_STATUSES.includes(t.status)).length;
  const completedCount = sourceTickets.filter((t) => t.status === 'Resolved' || t.status === 'Closed').length;
  const myName = persona === 'Service engineer' ? 'Amira Hassan' : null;

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    const arr = sourceTickets.filter((ticket) => {
      const isLive = LIVE_STATUSES.includes(ticket.status);
      if (subTab === 'Live' && !isLive) return false;
      if (subTab === 'Completed' && !(ticket.status === 'Resolved' || ticket.status === 'Closed')) return false;
      if (subTab === 'Live' && myName) {
        if (liveScope === 'My tickets' && ticket.owner !== myName) return false;
        if (liveScope === 'Unassigned' && ticket.owner) return false;
      }

      const stateTicketType = (ticketState[ticket.id]?.owner ? ticket.ticketType : ticket.ticketType) ?? ticket.domain;
      const ticketType = stateTicketType as TicketType5;
      if (types.length && !types.includes(ticketType)) return false;
      if (categories.length && !categories.includes(ticket.categoryKind ?? 'Incident')) return false;
      if (priorities.length && !priorities.includes(ticket.severity)) return false;
      if (statuses.length && !statuses.includes(ticket.status)) return false;
      if (apps.length && !apps.includes(ticket.app)) return false;
      if (owners.length && !owners.includes(ticketState[ticket.id]?.owner ?? ticket.owner)) return false;

      if (query) {
        const blob = `${ticket.id} ${ticket.title} ${ticket.app} ${ticket.owner}`.toLowerCase();
        if (!blob.includes(query)) return false;
      }
      return true;
    });

    arr.sort((a, b) => {
      let v = 0;
      if (sortKey === 'sla') {
        v = (a.slaMinutesRemaining ?? 99999) - (b.slaMinutesRemaining ?? 99999);
      } else if (sortKey === 'confidence') {
        v = a.confidence - b.confidence;
      } else if (sortKey === 'raised') {
        v = a.raisedAt.localeCompare(b.raisedAt);
      }
      return sortDir === 'asc' ? v : -v;
    });
    return arr;
  }, [
    sourceTickets,
    subTab,
    myName,
    liveScope,
    types,
    categories,
    priorities,
    statuses,
    apps,
    owners,
    search,
    sortKey,
    sortDir,
    ticketState,
  ]);

  const activeFilterCount = types.length + categories.length + priorities.length + statuses.length + apps.length + owners.length;

  const clearFilters = () => {
    setTypes([]);
    setCategories([]);
    setPriorities([]);
    setStatuses([]);
    setApps([]);
    setOwners([]);
  };

  const showOwner = persona !== 'Service engineer';
  const selectedIds = Object.keys(selected).filter((k) => selected[k]);
  const allVisibleSelected = filtered.length > 0 && filtered.every((t) => selected[t.id]);

  const toggleAllVisible = () => {
    const next = { ...selected };
    if (allVisibleSelected) filtered.forEach((t) => delete next[t.id]);
    else filtered.forEach((t) => (next[t.id] = true));
    setSelected(next);
  };

  const setSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((dir) => (dir === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir(key === 'confidence' ? 'desc' : 'asc');
    }
  };

  const visibleSet = useMemo(() => {
    const set = new Set<ColKey>(['expand', 'check', 'summary', 'priority', 'status']);
    if (viewportWidth >= 1100) {
      if (showOwner && subTab !== 'Completed') set.add('owner');
      set.add('sla');
      set.add('raised');
    }
    if (viewportWidth >= 1320) {
      set.add('app');
      set.add('confidence');
      set.add('autonomy');
    }
    if (viewportWidth >= 1500) {
      set.add('type');
      set.add('source');
    }
    if (persona === 'Manager' && subTab === 'Live') set.add('actions');
    return set;
  }, [viewportWidth, showOwner, subTab, persona]);

  const colDefs: ColDef[] = useMemo(() => {
    const defs: ColDef[] = [
      { key: 'expand', label: '', width: '28px' },
      { key: 'check', label: '', width: '32px' },
      { key: 'summary', label: 'ID and summary', width: 'minmax(200px,1fr)' },
      { key: 'autonomy', label: 'Autonomy', width: '84px' },
      { key: 'type', label: 'Type', width: '130px' },
      { key: 'priority', label: 'Priority', width: '70px' },
      { key: 'status', label: 'Status', width: '140px' },
      { key: 'app', label: 'Application', width: '120px' },
    ];
    if (showOwner && subTab !== 'Completed') defs.push({ key: 'owner', label: 'Assigned to', width: '140px' });
    defs.push({ key: 'confidence', label: 'AI confidence', width: '110px' });
    defs.push({ key: 'source', label: 'Source', width: '100px' });
    defs.push({ key: 'sla', label: subTab === 'Live' ? 'SLA' : 'Time to resolve', width: '96px' });
    defs.push({ key: 'raised', label: subTab === 'Live' ? 'Raised' : 'Recurrence', width: '100px' });
    if (persona === 'Manager' && subTab === 'Live') defs.push({ key: 'actions', label: '', width: '110px' });
    return defs;
  }, [showOwner, subTab, persona]);

  const activeCols = colDefs.filter((c) => visibleSet.has(c.key));
  const gridCols = activeCols.map((c) => c.width).join(' ');
  const hasHiddenCols = colDefs.some((c) => !visibleSet.has(c.key) && c.key !== 'expand' && c.key !== 'check');

  const promoteToRunbook = (id: string) => {
    toast.success(`Runbook drafted from ${id}`);
  };

  const renderCell = (col: ColKey, ticket: Ticket): React.ReactNode => {
    const conf = Math.round(ticket.confidence * 100);
    const ownerName = ticketState[ticket.id]?.owner ?? ticket.owner;

    switch (col) {
      case 'expand':
        return hasHiddenCols ? (
          <button
            onClick={(event) => {
              event.stopPropagation();
              setExpanded((prev) => ({ ...prev, [ticket.id]: !prev[ticket.id] }));
            }}
            className="si-icon-btn"
            aria-label="Expand row"
          >
            {expanded[ticket.id] ? <ChevronDownIcon size={14} /> : <DoubleChevronLeftIcon size={14} className="si-chevron-right" />}
          </button>
        ) : null;
      case 'check':
        return (
          <input
            type="checkbox"
            checked={!!selected[ticket.id]}
            onChange={(event) => setSelected((prev) => ({ ...prev, [ticket.id]: event.target.checked }))}
            onClick={(event) => event.stopPropagation()}
          />
        );
      case 'summary':
        return (
          <div className="min-w-0">
            <div className="text-[11px] font-mono si-teal-text underline-offset-2 hover:underline">{ticket.id}</div>
            <div className="text-[13px] text-foreground truncate">{ticket.title}</div>
          </div>
        );
      case 'autonomy':
        return ticket.agentAutonomy ? (
          <span title={`${AGENT_AUTONOMY_LABELS[ticket.agentAutonomy]} — ${AGENT_AUTONOMY_DESCRIPTIONS[ticket.agentAutonomy]}`} className={`inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-medium ${autonomyTone(ticket.agentAutonomy)}`}>
            {ticket.agentAutonomy}
          </span>
        ) : (
          <span className="text-[11px] text-muted-foreground">—</span>
        );
      case 'type': {
        const ticketType = (ticket.ticketType ?? ticket.domain) as TicketType5;
        const aiAlert = ticket.ticketSource === 'Reinvention.AI';
        return (
          <div className="flex items-center gap-1 flex-wrap">
            <span className={`inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-medium ${typeTone(ticketType)}`}>{ticketType}</span>
            {aiAlert && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-medium bg-teal-50 text-teal-700 border-teal-200">
                <BotIcon size={10} /> AI alert
              </span>
            )}
          </div>
        );
      }
      case 'priority':
        return <span className={`inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-medium ${severityTone(ticket.severity)}`}>{ticket.severity}</span>;
      case 'status':
        return (
          <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[11px] max-w-full ${statusTone(ticket.status)}`}>
            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusDot(ticket.status)}`} />
            <span className="truncate">{ticket.status}</span>
          </span>
        );
      case 'app':
        return (
          <div className="min-w-0">
            <div className="text-[12px] text-foreground truncate">{ticket.app}</div>
            <div className="text-[11px] text-muted-foreground truncate">{ticket.appSub}</div>
          </div>
        );
      case 'owner':
        return (
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-full si-teal-soft-bg si-teal-text text-[10px] font-medium flex items-center justify-center shrink-0">{ticket.ownerInitials}</div>
            <div className="min-w-0">
              <div className="text-[12px] text-foreground truncate">{ownerName}</div>
              <div className="text-[11px] text-muted-foreground truncate">{ticket.ownerRole}</div>
            </div>
          </div>
        );
      case 'confidence':
        return <AiConfidenceBadge confidence={conf} />;
      case 'source':
        return <SourceBadge source={ticket.ticketSource} />;
      case 'sla':
        return subTab === 'Live' ? (
          ticket.slaMinutesRemaining != null ? (
            <SlaCountdown initialMinutes={ticket.slaMinutesRemaining} />
          ) : (
            <span className="text-[11px] text-muted-foreground">—</span>
          )
        ) : (
          <span className="text-[12px] text-foreground">{ticket.timeToResolve ?? '—'}</span>
        );
      case 'raised':
        return subTab === 'Live' ? (
          <span className="text-[12px] text-foreground" title={`Raised ${ticket.raisedAt}`}>
            {ticket.timeSince}
          </span>
        ) : (
          <div className="flex items-center gap-1.5">
            {(ticket.recurrenceCount ?? 0) > 0 ? <span className="text-[12px] text-rose-600">x {ticket.recurrenceCount}</span> : <span className="text-[12px] text-emerald-600">stable</span>}
            <button
              onClick={(event) => {
                event.stopPropagation();
                promoteToRunbook(ticket.id);
              }}
              className="ml-1 inline-flex items-center text-[11px] si-teal-text hover:underline"
            >
              <BookmarkIcon size={12} /> Promote
            </button>
          </div>
        );
      case 'actions':
        return (
          <ReassignPopover
            ticket={ticket}
            onConfirm={(name, reason) => {
              setTicketState((prev) => ({ ...prev, [ticket.id]: { ...prev[ticket.id], owner: name } }));
              toast.success(`${ticket.id} reassigned to ${name}${reason ? ` — ${reason}` : ''}`);
            }}
          />
        );
    }
  };

  const renderHeader = (col: ColKey, label: string) => {
    if (col === 'check') {
      return <input type="checkbox" checked={allVisibleSelected} onChange={toggleAllVisible} aria-label="Select all visible" />;
    }
    if (col === 'expand') return null;
    if ((col === 'confidence' || (col === 'sla' && subTab === 'Live') || (col === 'raised' && subTab === 'Live')) && label) {
      const key = col === 'confidence' ? 'confidence' : col === 'sla' ? 'sla' : 'raised';
      return (
        <button onClick={() => setSort(key)} className="text-left inline-flex items-center gap-1">
          {label} <Sliders04Icon size={12} />
        </button>
      );
    }
    return <div>{label}</div>;
  };

  return (
    <div className="space-y-3 si-incidents-surface">
      {mode === 'create' && <NewIncidentForm onCancel={() => setMode('list')} />}

      {mode === 'list' && (
        <>
          <div className="flex items-center gap-6 flex-wrap">
            <h3 className="text-[14px] font-medium text-foreground">{title}</h3>
            {(['Live', 'Completed'] as SubTab[]).map((state) => {
              const active = subTab === state;
              const count = state === 'Live' ? liveCount : completedCount;
              return (
                <button key={state} onClick={() => setSubTab(state)} className={`relative py-1.5 text-[14px] transition-colors ${active ? 'text-foreground font-medium' : 'text-muted-foreground hover:text-foreground'}`}>
                  {state}
                  <span className="ml-1.5 text-[11px] text-muted-foreground">{count}</span>
                  {active && <span className="absolute left-0 right-0 -bottom-1 h-[2px] si-active-line rounded-full" />}
                </button>
              );
            })}

            {subTab === 'Live' && (
              <div className="ml-2 inline-flex items-center gap-1 rounded-md border border-border p-0.5 text-[11px]">
                {(['My tickets', 'All team', 'Unassigned'] as LiveScope[]).map((scope) => (
                  <button key={scope} onClick={() => setLiveScope(scope)} className={`si-scope-toggle px-2 py-1 rounded transition-colors ${liveScope === scope ? 'is-active' : 'text-muted-foreground hover:text-foreground'}`}>
                    {scope}
                  </button>
                ))}
              </div>
            )}

            {!hideNewIncident && (
              <div className="ml-auto">
                <button onClick={() => setMode('create')} className="si-token-button si-token-button-primary h-9 text-[12px]">
                  <UsersIcon size={12} /> New incident
                </button>
              </div>
            )}
          </div>

          <div className="si-filters-row flex items-center gap-2 flex-wrap">
            <label className="si-search-wrap si-search-control shrink-0">
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search incidents..."
                className="si-input si-search-input h-9 w-52 pl-8 text-[12px] rounded-lg"
              />
            </label>

            <MultiSelectFilter label="Priority" options={ALL_PRIORITIES.map((p) => ({ value: p, label: p, color: PRIORITY_COLORS[p] }))} selected={priorities} onChange={(v) => setPriorities(v as Severity[])} inlineLabel />
            <MultiSelectFilter label="Category" options={ALL_CATEGORIES.map((c) => ({ value: c, label: c }))} selected={categories} onChange={(v) => setCategories(v as TicketCategory[])} inlineLabel />
            <MultiSelectFilter label="Type" options={ALL_TYPES.map((t) => ({ value: t, label: t }))} selected={types} onChange={(v) => setTypes(v as TicketType5[])} inlineLabel />
            <MultiSelectFilter label="Status" options={ALL_STATUSES.map((s) => ({ value: s, label: s, color: STATUS_COLORS[s] }))} selected={statuses} onChange={(v) => setStatuses(v as Status[])} inlineLabel />
            <MultiSelectFilter label="Application" options={appOptions.map((a) => ({ value: a, label: a }))} selected={apps} onChange={setApps} inlineLabel />
            {showOwner && <MultiSelectFilter label="Assignee" options={ownerOptions.map((o) => ({ value: o, label: o }))} selected={owners} onChange={setOwners} inlineLabel />}

            {activeFilterCount > 0 && (
              <button onClick={clearFilters} className="h-9 w-9 shrink-0 inline-flex items-center justify-center rounded-lg border border-input text-muted-foreground hover:text-foreground hover:border-foreground/30 transition-colors" aria-label="Reset filters" title={`Reset filters · ${activeFilterCount} active`}>
                <SettingsRefreshIcon size={14} />
              </button>
            )}
          </div>

          <BulkActionsBar
            selectedIds={selectedIds}
            onClear={() => setSelected({})}
            onReassign={(name) => {
              const next = { ...ticketState };
              selectedIds.forEach((id) => (next[id] = { ...next[id], owner: name }));
              setTicketState(next);
              setSelected({});
            }}
            onEscalate={() => setSelected({})}
            onStatusChange={(status) => {
              const next = { ...ticketState };
              selectedIds.forEach((id) => (next[id] = { ...next[id], status }));
              setTicketState(next);
              setSelected({});
            }}
          />

          <div className="rounded-lg border border-border bg-card overflow-hidden">
            <div className="grid gap-3 px-4 py-2.5 border-b border-border text-[11px] text-foreground font-medium bg-white" style={{ gridTemplateColumns: gridCols }}>
              {activeCols.map((col) => (
                <div key={col.key}>{renderHeader(col.key, col.label)}</div>
              ))}
            </div>

            {filtered.length === 0 ? (
              <div className="px-4 py-10 text-center text-[12px] text-muted-foreground">No incidents match the current filters.</div>
            ) : (
              filtered.map((ticket) => {
                const hiddenCols = colDefs.filter((col) => !visibleSet.has(col.key) && col.key !== 'expand' && col.key !== 'check');
                return (
                  <div key={ticket.id} className="border-b border-border last:border-0">
                    <div onClick={() => onOpen?.(ticket)} className="grid gap-3 px-4 py-2.5 items-center hover:bg-muted/40 transition-colors cursor-pointer" style={{ gridTemplateColumns: gridCols }}>
                      {activeCols.map((col) => (
                        <div key={col.key} className="min-w-0">
                          {renderCell(col.key, ticket)}
                        </div>
                      ))}
                    </div>

                    {expanded[ticket.id] && hiddenCols.length > 0 && (
                      <div className="px-4 pb-3 pt-1 bg-muted/20">
                        <dl className="grid grid-cols-2 md:grid-cols-3 gap-x-6 gap-y-1.5 text-[11px]">
                          {hiddenCols.map((col) => (
                            <div key={col.key} className="flex items-start gap-2 min-w-0">
                              <dt className="text-muted-foreground shrink-0 w-24">{col.label}</dt>
                              <dd className="min-w-0 flex-1">{renderCell(col.key, ticket)}</dd>
                            </div>
                          ))}
                        </dl>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default IncidentsTable;