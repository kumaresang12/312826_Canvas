import React, { useState } from 'react';
import { AlertTriangleIcon, ClipboardIcon, Sliders04Icon } from '@riai/canvas-ui';
import { APP_HEALTH, LIVE_STATUSES, TICKETS, type Severity, type Ticket } from '../../mock/data';
import AiInsightsStrip from './AiInsightsStrip';
import MyWorkCard from './MyWorkCard';
import OverviewKpis from './OverviewKpis';

interface Props {
  onOpen?: (ticket: Ticket) => void;
  onJumpIncidents?: () => void;
  onJumpSystemHealth?: () => void;
  onJumpProactive?: () => void;
  onPriorityClick?: (priority: Severity) => void;
  onKpiDoubleClick?: (label: string) => void;
}

const heatBg: Record<string, string> = {
  ok: 'bg-emerald-50 border-emerald-100 text-emerald-800',
  low: 'bg-amber-50 border-amber-100 text-amber-800',
  med: 'bg-orange-50 border-orange-100 text-orange-800',
  high: 'bg-rose-50 border-rose-100 text-rose-800',
};

const slaColor = (state: Ticket['slaState']) =>
  state === 'danger' ? 'text-rose-600' : state === 'warn' ? 'text-amber-600' : 'text-emerald-600';

const priorityRank = (severity: Ticket['severity']) =>
  severity === 'P1' ? 0 : severity === 'P2' ? 1 : severity === 'P3' ? 2 : 3;

const PriorityBadge: React.FC<{ value: Ticket['severity'] }> = ({ value }) => (
  <span className="inline-flex items-center rounded border border-border px-1.5 py-0.5 text-[10px]">{value}</span>
);

const TeamTicketsPanel: React.FC<{ onOpen?: (t: Ticket) => void; onViewAll?: () => void }> = ({ onOpen, onViewAll }) => {
  const rows = TICKETS.filter((ticket) => LIVE_STATUSES.includes(ticket.status))
    .sort((a, b) => priorityRank(a.severity) - priorityRank(b.severity))
    .slice(0, 6);

  return (
    <div className="rounded-lg border border-border bg-card">
      <div className="flex items-center gap-2 px-4 py-3 border-b border-border">
        <ClipboardIcon size={14} className="text-teal-600" aria-hidden />
        <h3 className="text-[13px] font-medium text-foreground">My team's tickets</h3>
        <span className="text-[11px] text-muted-foreground">{rows.length} active</span>
        <button onClick={onViewAll} className="ml-auto inline-flex items-center gap-1 text-[12px] text-teal-600 hover:underline">
          View all <span aria-hidden>→</span>
        </button>
      </div>

      <div className="divide-y divide-border">
        <div className="grid grid-cols-[100px_80px_1fr_130px_90px_100px_100px] gap-3 px-4 py-2 text-[10px] uppercase tracking-wide text-muted-foreground bg-muted/20">
          <div>ID</div>
          <div>Priority</div>
          <div>Title</div>
          <div>Owner</div>
          <div>SLA left</div>
          <div>Status</div>
          <div>Last update</div>
        </div>
        {rows.map((ticket) => (
          <button
            key={ticket.id}
            onClick={() => onOpen?.(ticket)}
            className="w-full grid grid-cols-[100px_80px_1fr_130px_90px_100px_100px] gap-3 px-4 py-2.5 hover:bg-muted/40 transition-colors items-center text-left"
          >
            <span className="text-[11px] font-mono text-teal-600">{ticket.id}</span>
            <PriorityBadge value={ticket.severity} />
            <div className="min-w-0">
              <div className="text-[12px] text-foreground truncate">{ticket.title}</div>
              <div className="text-[11px] text-muted-foreground truncate">{ticket.app}</div>
            </div>
            <span className="text-[11px] text-foreground truncate">{ticket.owner}</span>
            <span className={`text-[12px] font-medium ${slaColor(ticket.slaState)}`}>{ticket.sla}</span>
            <span className="text-[11px] text-foreground">{ticket.status}</span>
            <span className="text-[11px] text-muted-foreground">{ticket.lastUpdatedTime}</span>
          </button>
        ))}
      </div>
    </div>
  );
};

const ManagerOverview: React.FC<Props> = ({
  onOpen,
  onJumpIncidents,
  onJumpSystemHealth,
  onJumpProactive,
  onPriorityClick,
  onKpiDoubleClick,
}) => {
  const [appHealthSort, setAppHealthSort] = useState<'open-desc' | 'sla' | 'alpha'>('open-desc');

  const sortedApps = [...APP_HEALTH].sort((a, b) => {
    if (appHealthSort === 'alpha') return a.name.localeCompare(b.name);
    if (appHealthSort === 'open-desc') return (b.openCount ?? 0) - (a.openCount ?? 0);
    const am = a.slaProximityMinutes ?? 99999;
    const bm = b.slaProximityMinutes ?? 99999;
    return am - bm;
  });

  const slaRisk = TICKETS.filter((ticket) => ticket.slaState !== 'ok').slice(0, 3);

  return (
    <div className="space-y-5 si-overview-surface">
      <MyWorkCard />

      <TeamTicketsPanel onOpen={onOpen} onViewAll={onJumpIncidents} />

      <OverviewKpis onDoubleClick={(label) => onKpiDoubleClick?.(label)} onPriorityClick={onPriorityClick} />

      <AiInsightsStrip onJumpChange={onJumpProactive} onJumpPredicted={onJumpProactive} />

      <div className="rounded-lg border border-border bg-card p-4">
        <div className="flex items-center justify-between mb-3 flex-wrap gap-3">
          <h3 className="text-[13px] font-medium text-foreground">System health - 630 components</h3>
          <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1 text-foreground"><Sliders04Icon size={12} aria-hidden /> Sort</span>
            <select
              value={appHealthSort}
              onChange={(event) => setAppHealthSort(event.target.value as typeof appHealthSort)}
              className="text-[11px] border border-border rounded px-1.5 py-0.5 bg-background"
            >
              <option value="open-desc">Open tickets (desc)</option>
              <option value="sla">SLA proximity</option>
              <option value="alpha">Alphabetical</option>
            </select>
            <span className="mx-2 w-px h-3 bg-border" />
            {[
              ['bg-emerald-100', 'Healthy'],
              ['bg-amber-100', '1-2'],
              ['bg-orange-100', '3-5'],
              ['bg-rose-100', 'P1/P2'],
            ].map(([klass, label]) => (
              <span key={label} className="inline-flex items-center gap-1">
                <span className={`w-2 h-2 rounded-sm ${klass}`} />
                {label}
              </span>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-6 gap-2">
          {sortedApps.slice(0, 18).map((app) => (
            <div key={app.name} className={`text-left rounded-md border p-2 transition-all hover:shadow-sm ${heatBg[app.status]}`}>
              <div className="text-[11px] font-medium truncate">{app.name}</div>
              <div className="text-[10px] opacity-80 mt-0.5">{app.openLabel}</div>
            </div>
          ))}
        </div>
        <div className="mt-3 text-[11px] text-muted-foreground">
          Showing 18 of 630 -{' '}
          <button onClick={onJumpSystemHealth} className="text-teal-600 hover:underline inline-flex items-center gap-1">
            View all in System Health <span aria-hidden>→</span>
          </button>
        </div>
      </div>

      <div className="rounded-lg border border-border bg-card">
        <div className="flex items-center gap-2 px-4 py-3 border-b border-border">
          <AlertTriangleIcon size={14} className="text-rose-600" aria-hidden />
          <h3 className="text-[13px] font-medium text-foreground">SLA breach risk</h3>
          <span className="text-[11px] text-muted-foreground">{slaRisk.length} tickets</span>
        </div>
        {slaRisk.map((ticket) => (
          <button
            key={ticket.id}
            onClick={() => onOpen?.(ticket)}
            className="w-full text-left flex items-center gap-3 px-4 py-2.5 border-b border-border last:border-0 hover:bg-muted/40 transition-colors"
          >
            <span className={`text-[12px] font-medium ${slaColor(ticket.slaState)}`}>{ticket.sla}</span>
            <span className="text-[11px] font-mono text-teal-600">{ticket.id}</span>
            <div className="flex-1 min-w-0">
              <div className="text-[12px] text-foreground truncate">{ticket.title}</div>
              <div className="text-[11px] text-muted-foreground truncate">{ticket.app} - {ticket.severity} - {ticket.owner}</div>
            </div>
            <PriorityBadge value={ticket.severity} />
          </button>
        ))}
      </div>
    </div>
  );
};

export default ManagerOverview;