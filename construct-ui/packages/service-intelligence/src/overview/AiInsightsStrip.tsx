import React from 'react';
import { AlertTriangleIcon, SparklesIcon } from '@riai/canvas-ui';
import { CHANGES, type ChangeRisk } from '../../mock/data';

interface AlertItem {
  id: string;
  app: string;
  message: string;
  similar?: string;
}

const SEED: AlertItem[] = [
  {
    id: 'pa1',
    app: 'SAP ECC',
    message:
      'Queue depth trending up - similar pattern preceded INC0009244 (4 weeks ago).',
    similar: 'INC0009244',
  },
  {
    id: 'pa2',
    app: 'Azure AD',
    message: 'Token issuance latency P95 +38% over baseline - no incident yet.',
  },
  {
    id: 'pa3',
    app: 'Oracle EBS',
    message:
      'Concurrent program failure rate climbing - review batch schedule overlap.',
    similar: 'INC0009811',
  },
];

interface Props {
  onJumpChange?: () => void;
  onJumpPredicted?: () => void;
}

const AiInsightsStrip: React.FC<Props> = ({ onJumpChange, onJumpPredicted }) => {
  const [alerts, setAlerts] = React.useState<AlertItem[]>(SEED);
  const [tab, setTab] = React.useState<'predicted' | 'changes'>('predicted');
  const [now, setNow] = React.useState(0);

  React.useEffect(() => {
    const interval = window.setInterval(() => setNow((n) => n + 1), 30000);
    return () => window.clearInterval(interval);
  }, []);

  const highRisk: ChangeRisk[] = CHANGES.filter((c) => c.level !== 'low').slice(0, 3);

  return (
    <div className="rounded-lg border border-teal-200 bg-teal-50/40 p-3">
      <div className="flex items-center gap-3 mb-3 flex-wrap">
        <SparklesIcon size={14} className="text-teal-600" aria-hidden />
        <span className="text-[12px] font-medium text-foreground">AI insights</span>
        <div className="inline-flex items-center rounded-md border border-border bg-background p-0.5 text-[11px]">
          <button
            onClick={() => setTab('predicted')}
            className={`si-ai-toggle-btn px-2 py-0.5 rounded transition-colors ${tab === 'predicted' ? 'is-active' : 'text-muted-foreground hover:text-foreground'}`}
          >
            Predicted incidents <span className="opacity-70">- {alerts.length}</span>
          </button>
          <button
            onClick={() => setTab('changes')}
            className={`si-ai-toggle-btn px-2 py-0.5 rounded transition-colors ${tab === 'changes' ? 'is-active' : 'text-muted-foreground hover:text-foreground'}`}
          >
            High-risk changes (24h) <span className="opacity-70">- {highRisk.length}</span>
          </button>
        </div>
        <span className="ml-auto text-[10px] text-muted-foreground">Refreshed {now * 30}s ago</span>
        {tab === 'changes' && onJumpChange && (
          <button onClick={onJumpChange} className="text-[11px] text-teal-600 hover:underline inline-flex items-center gap-1">
            View all <span aria-hidden>→</span>
          </button>
        )}
        {tab === 'predicted' && onJumpPredicted && (
          <button onClick={onJumpPredicted} className="text-[11px] text-teal-600 hover:underline inline-flex items-center gap-1">
            View all <span aria-hidden>→</span>
          </button>
        )}
      </div>

      {tab === 'predicted' ? (
        alerts.length === 0 ? (
          <div className="text-[12px] text-muted-foreground px-1 py-2">No active predictions.</div>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            {alerts.map((alert) => (
              <div key={alert.id} className="rounded-md border border-teal-100 bg-white px-3 py-2 text-[12px] relative">
                <button
                  onClick={() => setAlerts((prev) => prev.filter((item) => item.id !== alert.id))}
                  className="absolute top-1.5 right-1.5 text-muted-foreground hover:text-foreground"
                  aria-label={`Dismiss ${alert.app} alert`}
                >
                  ×
                </button>
                <div className="text-[11px] font-medium text-teal-700 mb-0.5 pr-4">{alert.app}</div>
                <div className="text-foreground leading-snug pr-4">{alert.message}</div>
                {alert.similar && (
                  <button className="mt-1.5 text-[11px] text-teal-600 hover:underline inline-flex items-center gap-1">
                    Review {alert.similar} <span aria-hidden>→</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        )
      ) : (
        <div className="grid grid-cols-3 gap-2">
          {highRisk.map((change) => (
            <div key={change.id} className="rounded-md border border-rose-100 bg-white px-3 py-2 text-[12px] relative">
              <div className="absolute top-1.5 right-1.5">
                <span
                  className={`inline-flex items-center rounded border px-1 py-0 text-[9px] ${change.level === 'high' ? 'border-rose-300 text-rose-700' : 'border-amber-300 text-amber-700'}`}
                >
                  {change.level === 'high' ? 'High' : 'Medium'}
                </span>
              </div>
              <div className="flex items-center gap-1.5 mb-0.5 pr-12">
                <AlertTriangleIcon size={12} className={change.level === 'high' ? 'text-rose-600' : 'text-amber-600'} aria-hidden />
                <span className="text-[11px] font-medium text-teal-700">{change.application}</span>
              </div>
              <div className="text-foreground leading-snug pr-4">{change.title}</div>
              <div className="text-[10px] text-muted-foreground mt-0.5">
                {change.scheduledDate} - {change.scheduledTime} - {Math.round(change.probability * 100)}% probability
              </div>
              <button className="mt-1.5 text-[11px] text-teal-600 hover:underline inline-flex items-center gap-1">
                Review {change.id} <span aria-hidden>→</span>
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default AiInsightsStrip;