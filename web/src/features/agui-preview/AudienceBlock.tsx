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
    <section className="rounded-2xl border border-ink-100 bg-white p-5 shadow-sm">
      <header className="flex items-center justify-between mb-3">
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-400">
            Audience
          </div>
          <h3 className="text-base font-semibold text-ink-900">Segments to consider</h3>
        </div>
        <span
          className={`text-[11px] px-2 py-0.5 rounded-full ${
            hasData ? 'bg-emerald-50 text-emerald-700' : 'bg-ink-50 text-ink-500'
          }`}
        >
          {hasData ? `${segments.length} from Canon` : loading ? 'streaming…' : 'awaiting run'}
        </span>
      </header>

      {!hasData && (
        <div className="flex items-center gap-2 text-[12px] text-ink-400 py-6 justify-center">
          {loading ? (
            <>
              <span className="inline-block w-2 h-2 rounded-full bg-ink-300 animate-pulse" />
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
              className="flex items-start gap-3 rounded-xl border border-ink-100 px-3 py-2.5"
            >
              <div className="w-8 h-8 rounded-lg bg-ink-50 text-ink-700 flex items-center justify-center text-[11px] font-semibold flex-shrink-0">
                {s.name.slice(0, 2).toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-medium text-ink-900 truncate">{s.name}</span>
                  {typeof s.size === 'number' && (
                    <span className="text-[11px] text-ink-400 whitespace-nowrap">
                      {s.size.toLocaleString()} reach
                    </span>
                  )}
                </div>
                {s.description && (
                  <p className="text-[12px] text-ink-500 mt-0.5 line-clamp-2">{s.description}</p>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
