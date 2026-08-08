import React, { useState } from 'react';

type Timeframe = '1h' | '1d' | '1w' | '1m' | '1q' | '1y';

interface Props {
  onDoubleClick?: (key: string) => void;
  onPriorityClick?: (priority: 'P1' | 'P2' | 'P3' | 'P4') => void;
}

const TEAL = 'var(--color-brand-teal, #1a9d8f)';
const AMBER = 'var(--color-warning, #d97706)';
const ROSE = 'var(--color-danger, #e11d48)';
const SLATE = 'var(--color-text-tertiary, #94a3b8)';

const TIMEFRAMES: { key: Timeframe; label: string }[] = [
  { key: '1h', label: 'Past hour' },
  { key: '1d', label: 'Past day' },
  { key: '1w', label: 'Past week' },
  { key: '1m', label: 'Past month' },
  { key: '1q', label: 'Past quarter' },
  { key: '1y', label: 'Past year' },
];

const trend = (deltaPct: number, lowerIsBetter?: boolean) => {
  const isImprovement = lowerIsBetter ? deltaPct < 0 : deltaPct > 0;
  return {
    arrow: isImprovement ? '↓' : '↑',
    colorClass: isImprovement ? 'text-emerald-600' : 'text-rose-600',
  };
};

const INCIDENTS_BY_TF: Record<Timeframe, { total: number; open: number; pending: number; hold: number; delta: number; slaRisk: number }> = {
  '1h': { total: 3, open: 2, pending: 1, hold: 0, delta: 5, slaRisk: 1 },
  '1d': { total: 19, open: 12, pending: 4, hold: 3, delta: 0.6, slaRisk: 3 },
  '1w': { total: 84, open: 38, pending: 24, hold: 22, delta: -4.2, slaRisk: 7 },
  '1m': { total: 312, open: 84, pending: 110, hold: 118, delta: -8.5, slaRisk: 14 },
  '1q': { total: 942, open: 96, pending: 290, hold: 556, delta: -12, slaRisk: 22 },
  '1y': { total: 3712, open: 110, pending: 920, hold: 2682, delta: -18, slaRisk: 41 },
};

const MTTR_BY_TF: Record<Timeframe, { value: number; delta: number; pts: number[]; labels: string[]; target: number }> = {
  '1h': { value: 2.1, delta: -3, pts: [3.0, 2.7, 2.4, 2.2, 2.1], labels: ['55m', '45m', '30m', '15m', 'now'], target: 3.0 },
  '1d': { value: 3.2, delta: -0.6, pts: [4.5, 3.8, 3.3, 3.0, 2.8], labels: ['May 1', 'May 2', 'May 3', 'May 4', 'May 5'], target: 3.0 },
  '1w': { value: 3.5, delta: -2.4, pts: [4.8, 4.2, 3.9, 3.6, 3.5], labels: ['Mon', 'Wed', 'Fri', 'Sun', 'Tue'], target: 3.0 },
  '1m': { value: 3.8, delta: -6.1, pts: [5.2, 4.8, 4.4, 4.0, 3.8], labels: ['Wk 1', 'Wk 2', 'Wk 3', 'Wk 4', 'Wk 5'], target: 3.0 },
  '1q': { value: 4.1, delta: -11, pts: [5.6, 5.2, 4.8, 4.4, 4.1], labels: ['Apr', 'May', 'Jun', 'Jul', 'Aug'], target: 3.0 },
  '1y': { value: 4.8, delta: -22, pts: [6.8, 6.1, 5.6, 5.0, 4.8], labels: ['Q1', 'Q2', 'Q3', 'Q4', 'Now'], target: 3.0 },
};

const PRIORITY_BY_TF: Record<Timeframe, { code: 'P1' | 'P2' | 'P3' | 'P4'; v: number }[]> = {
  '1h': [{ code: 'P1', v: 1 }, { code: 'P2', v: 1 }, { code: 'P3', v: 1 }, { code: 'P4', v: 0 }],
  '1d': [{ code: 'P1', v: 5 }, { code: 'P2', v: 7 }, { code: 'P3', v: 4 }, { code: 'P4', v: 3 }],
  '1w': [{ code: 'P1', v: 18 }, { code: 'P2', v: 32 }, { code: 'P3', v: 21 }, { code: 'P4', v: 13 }],
  '1m': [{ code: 'P1', v: 54 }, { code: 'P2', v: 118 }, { code: 'P3', v: 88 }, { code: 'P4', v: 52 }],
  '1q': [{ code: 'P1', v: 162 }, { code: 'P2', v: 358 }, { code: 'P3', v: 264 }, { code: 'P4', v: 158 }],
  '1y': [{ code: 'P1', v: 648 }, { code: 'P2', v: 1432 }, { code: 'P3', v: 1056 }, { code: 'P4', v: 576 }],
};

const TimeframeSelect: React.FC<{ value: Timeframe; onChange: (v: Timeframe) => void }> = ({ value, onChange }) => (
  <select
    value={value}
    onChange={(event) => onChange(event.target.value as Timeframe)}
    className="text-[10px] border border-border rounded px-1.5 py-0.5 bg-background text-muted-foreground hover:text-foreground focus:outline-none focus:ring-1 focus:ring-teal-500"
  >
    {TIMEFRAMES.map((timeframe) => (
      <option key={timeframe.key} value={timeframe.key}>
        {timeframe.label}
      </option>
    ))}
  </select>
);

const CardShell: React.FC<{
  title: string;
  onDouble?: () => void;
  children: React.ReactNode;
  timeframe: Timeframe;
  onTimeframe: (v: Timeframe) => void;
}> = ({ title, onDouble, children, timeframe, onTimeframe }) => (
  <div onDoubleClick={onDouble} className="rounded-lg border border-border bg-card p-4 hover:border-[hsl(var(--c-teal,175 65% 40%)/0.30)] transition-colors">
    <div className="flex items-start justify-between mb-3 gap-2">
      <h4 className="text-[13px] text-foreground font-medium">{title}</h4>
      <TimeframeSelect value={timeframe} onChange={onTimeframe} />
    </div>
    {children}
  </div>
);

const TrendChip: React.FC<{ deltaPct: number; lowerIsBetter?: boolean }> = ({ deltaPct, lowerIsBetter }) => {
  const t = trend(deltaPct, lowerIsBetter);
  return (
    <span className={`text-[11px] inline-flex items-center gap-1 ${t.colorClass}`}>
      {t.arrow} {Math.abs(deltaPct)}%
    </span>
  );
};

const Sparkline: React.FC<{ pts: number[]; labels: string[]; target: number }> = ({ pts, labels, target }) => {
  const w = 220;
  const h = 70;
  const max = Math.max(...pts, target);
  const min = Math.min(...pts, target);
  const range = max - min || 1;
  const step = w / (pts.length - 1);
  const coords = pts.map((v, i) => [i * step, h - ((v - min) / range) * (h - 16) - 8] as const);
  const d = coords.map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${x} ${y}`).join(' ');
  const area = `${d} L${w} ${h} L0 ${h} Z`;
  const targetY = h - ((target - min) / range) * (h - 16) - 8;
  return (
    <div>
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full" style={{ height: h }}>
        <defs>
          <linearGradient id="spark" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor={TEAL} stopOpacity="0.35" />
            <stop offset="100%" stopColor={TEAL} stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={area} fill="url(#spark)" />
        <line x1="0" x2={w} y1={targetY} y2={targetY} stroke={AMBER} strokeWidth="1" strokeDasharray="3 3" opacity={0.5} />
        <text x={w - 2} y={targetY - 3} fontSize="8" fill={AMBER} textAnchor="end">SLA target {target}h</text>
        <path d={d} stroke={TEAL} strokeWidth="1.5" fill="none" />
        {coords.map(([x, y], i) => (
          <circle key={labels[i]} cx={x} cy={y} r="3.5" fill="white" stroke={TEAL} strokeWidth="1.25">
            <title>{`${labels[i]} - ${pts[i]}h`}</title>
          </circle>
        ))}
      </svg>
      <div className="grid text-[10px] text-muted-foreground mt-1" style={{ gridTemplateColumns: `repeat(${labels.length}, 1fr)` }}>
        {labels.map((label) => (
          <span key={label} className="text-center">{label}</span>
        ))}
      </div>
    </div>
  );
};

const Donut: React.FC<{ tf: Timeframe; onPriorityClick?: (p: 'P1' | 'P2' | 'P3' | 'P4') => void }> = ({ tf, onPriorityClick }) => {
  const colors: Record<string, string> = { P1: ROSE, P2: AMBER, P3: TEAL, P4: SLATE };
  const labels: Record<string, string> = { P1: 'Priority 1', P2: 'Priority 2', P3: 'Priority 3', P4: 'Priority 4' };
  const raw = PRIORITY_BY_TF[tf];
  const total = raw.reduce((s, d) => s + d.v, 0);
  const data = raw.map((d) => ({ ...d, l: labels[d.code], c: colors[d.code], pct: total === 0 ? 0 : (d.v / total) * 100 }));
  const r = 38;
  const c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <div className="flex items-center gap-4">
      <svg viewBox="0 0 100 100" className="w-[90px] h-[90px] -rotate-90">
        <circle cx="50" cy="50" r={r} fill="none" stroke="hsl(var(--muted, 220 12% 94%))" strokeWidth="10" />
        {data.map((d) => {
          const len = total === 0 ? 0 : (d.v / total) * c;
          const circle = (
            <circle
              key={d.l}
              cx="50"
              cy="50"
              r={r}
              fill="none"
              stroke={d.c}
              strokeWidth="10"
              strokeDasharray={`${len} ${c - len}`}
              strokeDashoffset={-offset}
            />
          );
          offset += len;
          return circle;
        })}
        <text x="50" y="50" textAnchor="middle" dy="0" className="rotate-90 origin-center" fontSize="14" fontWeight="500" fill="hsl(var(--foreground, 222 10% 10%))">{total}</text>
        <text x="50" y="50" textAnchor="middle" dy="11" className="rotate-90 origin-center" fontSize="6" fill="hsl(var(--muted-foreground, 220 8% 45%))">Total</text>
      </svg>
      <div className="flex-1 space-y-1">
        {data.map((d) => (
          <button
            key={d.l}
            onClick={(event) => {
              event.stopPropagation();
              onPriorityClick?.(d.code);
            }}
            className="w-full grid grid-cols-[1fr_auto_auto_auto] items-center gap-2 text-[11px] py-0.5 px-1 rounded hover:bg-muted/60 transition-colors"
          >
            <span className="text-muted-foreground inline-flex items-center gap-1.5 text-left">
              <span className="w-1.5 h-1.5 rounded-full" style={{ background: d.c }} />
              {d.l}
            </span>
            <span className="text-foreground tabular-nums">{d.v}</span>
            <span className="text-muted-foreground tabular-nums w-10 text-right">{d.pct.toFixed(1)}%</span>
            <span className="text-muted-foreground" aria-hidden>›</span>
          </button>
        ))}
      </div>
    </div>
  );
};

const ProgressRow: React.FC<{ label: string; value: number; max: number }> = ({ label, value, max }) => (
  <div className="grid grid-cols-[70px_1fr_auto] items-center gap-2 text-[11px]">
    <span className="text-muted-foreground">{label}</span>
    <div className="h-1.5 rounded-full bg-muted overflow-hidden">
      <div className="h-full rounded-full" style={{ width: `${max === 0 ? 0 : (value / max) * 100}%`, background: TEAL }} />
    </div>
    <span className="text-foreground tabular-nums">{value}</span>
  </div>
);

const OverviewKpis: React.FC<Props> = ({ onDoubleClick, onPriorityClick }) => {
  const [tfIncidents, setTfIncidents] = useState<Timeframe>('1d');
  const [tfMttr, setTfMttr] = useState<Timeframe>('1d');
  const [tfPriority, setTfPriority] = useState<Timeframe>('1d');

  const inc = INCIDENTS_BY_TF[tfIncidents];
  const mttr = MTTR_BY_TF[tfMttr];

  return (
    <div className="grid grid-cols-3 gap-4">
      <CardShell title="Incidents assigned to you" onDouble={() => onDoubleClick?.('Incidents assigned to you')} timeframe={tfIncidents} onTimeframe={setTfIncidents}>
        <div className="flex items-baseline justify-between">
          <div className="text-[34px] font-medium text-foreground leading-none">{inc.total}</div>
          <TrendChip deltaPct={inc.delta} lowerIsBetter />
        </div>
        <div className="mt-4 space-y-2">
          <ProgressRow label="Open" value={inc.open} max={inc.total} />
          <ProgressRow label="Pending" value={inc.pending} max={inc.total} />
          <ProgressRow label="On hold" value={inc.hold} max={inc.total} />
        </div>
        <div className="mt-3 flex items-center gap-1 text-[11px] text-teal-600">⚠ {inc.slaRisk} are SLA-risk {'<'} 2h</div>
      </CardShell>

      <CardShell title="Mean time to response" onDouble={() => onDoubleClick?.('Mean time to response')} timeframe={tfMttr} onTimeframe={setTfMttr}>
        <div className="flex items-baseline justify-between">
          <div className="text-[34px] font-medium text-foreground leading-none">
            {mttr.value} <span className="text-[18px] text-muted-foreground">hrs</span>
          </div>
          <TrendChip deltaPct={mttr.delta} lowerIsBetter />
        </div>
        <div className="mt-3">
          <Sparkline pts={mttr.pts} labels={mttr.labels} target={mttr.target} />
        </div>
      </CardShell>

      <CardShell title="Tickets by priority" onDouble={() => onDoubleClick?.('Tickets by priority')} timeframe={tfPriority} onTimeframe={setTfPriority}>
        <div className="pt-2">
          <Donut tf={tfPriority} onPriorityClick={onPriorityClick} />
        </div>
      </CardShell>
    </div>
  );
};

export default OverviewKpis;