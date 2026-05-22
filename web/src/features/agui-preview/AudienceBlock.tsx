/**
 * AudienceBlock — Marcelo "Block" component for the Audience Segment field.
 *
 * Approximates Figma node 404:183810 (UMP-Next-design-file frame 829:92148).
 * Faithful enough for the L1 transport spike — the visual will tighten once
 * Marcelo lands the final block spec. Don't gold-plate this; the point of
 * the spike is that *the data flows*, not that this is pixel-perfect.
 */

import type { AudienceSegment } from './types';

interface AudienceBlockProps {
  segments: AudienceSegment[];
  /** True between RUN_STARTED and the first STATE_DELTA carrying audienceOptions. */
  loading: boolean;
}

export function AudienceBlock({ segments, loading }: AudienceBlockProps) {
  const hasData = segments.length > 0;

  return (
    <section className="rounded-2xl border border-border-default bg-bg-white p-5 shadow-sm">
      <header className="flex items-center justify-between mb-3">
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-wider text-text-caption">
            Audience
          </div>
          <h3 className="text-base font-semibold text-text-primary">Segments to consider</h3>
        </div>
        <span
          className={`text-[11px] px-2 py-0.5 rounded-full ${
            hasData ? 'bg-success-light text-success-text' : 'bg-bg-muted text-text-secondary'
          }`}
        >
          {hasData ? `${segments.length} from Canon` : loading ? 'streaming…' : 'awaiting run'}
        </span>
      </header>

      {!hasData && (
        <div className="flex items-center gap-2 text-[12px] text-text-caption py-6 justify-center">
          {loading ? (
            <>
              <span className="inline-block w-2 h-2 rounded-full bg-border-default animate-pulse" />
              <span>Waiting for the next STATE_DELTA…</span>
            </>
          ) : (
            <span>Run the brief to populate this block.</span>
          )}
        </div>
      )}

      {hasData && (
        <ul className="flex flex-col gap-2">
          {segments.map((s) => (
            <li
              key={s.id}
              className="flex items-start gap-3 rounded-xl border border-border-default px-3 py-2.5"
            >
              <div className="w-8 h-8 rounded-lg bg-bg-muted text-text-primary flex items-center justify-center text-[11px] font-semibold flex-shrink-0">
                {s.name.slice(0, 2).toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-medium text-text-primary truncate">{s.name}</span>
                  {typeof s.size === 'number' && (
                    <span className="text-[11px] text-text-caption whitespace-nowrap">
                      {s.size.toLocaleString()} reach
                    </span>
                  )}
                </div>
                {s.description && (
                  <p className="text-[12px] text-text-secondary mt-0.5 line-clamp-2">{s.description}</p>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
