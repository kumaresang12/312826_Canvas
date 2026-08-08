import React from 'react';
import { CalendarIcon, SparklesIcon } from '@riai/canvas-ui';

const SHIFT_WINDOW = '08:00-16:00 GMT';

const STATS = {
  assigned: '6',
  resolved: '3',
  aiAssisted: '4',
  sla: '+2.1%',
  mttr: '2h 38m',
};

const METRICS = [
  { label: 'Assigned', value: STATS.assigned, tone: 'text-foreground', sub: 'Current shift' },
  { label: 'Resolved', value: STATS.resolved, tone: 'text-emerald-600', sub: 'Closed or resolved' },
  { label: 'AI-assisted', value: STATS.aiAssisted, tone: 'text-teal-600', sub: 'Accepted suggestions' },
  { label: 'SLA health vs prior', value: STATS.sla, tone: 'text-amber-600', sub: 'Within target' },
  { label: 'My MTTR', value: STATS.mttr, tone: 'text-foreground', sub: 'Current shift' },
];

const MyWorkCard: React.FC = () => {
  return (
    <div className="rounded-lg border border-teal-200/70 bg-card overflow-hidden">
      <div className="px-4 py-3 border-b border-border bg-teal-50/40">
        <div className="text-[11px] text-muted-foreground uppercase tracking-wide inline-flex items-center gap-1.5">
          <SparklesIcon size={12} className="text-teal-600" aria-hidden /> My work
        </div>
        <div className="text-[14px] text-foreground font-medium mt-0.5">Good morning - here is your activity.</div>
        <div className="text-[11px] text-muted-foreground mt-0.5 inline-flex items-center gap-1">
          <CalendarIcon size={12} aria-hidden /> Current shift: {SHIFT_WINDOW}
        </div>
      </div>
      <div className="grid grid-cols-5 divide-x divide-border">
        {METRICS.map((metric) => (
          <div key={metric.label} className="px-4 py-3">
            <div className={`text-[22px] font-medium leading-none ${metric.tone}`}>{metric.value}</div>
            <div className="text-[11px] text-foreground mt-1.5">{metric.label}</div>
            <div className="text-[10px] text-muted-foreground mt-0.5">{metric.sub}</div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default MyWorkCard;