import { useState } from 'react';
import type { ReactNode } from 'react';

import type { CanonSourceItem, CanonSourceIndicator } from '../../api/ump-api';
import type { Brief } from '../../types/brief';
import ContextProductPill from './ContextProductPill';

// Canon right-rail panel, wired to live Canon data.
//
// Replaces the earlier hardcoded Figma stubs. The panel renders the real
// per-section source material served by
// `GET /v1/briefs/{id}/sections/{code}/canon-context`.
//
// The parent (UmpBriefEditPage) fetches on section-select and passes the
// result in via `canon`, so:
//   - the fetch is NOT gated on the rail being visible, and
//   - the result is cached per section across re-selects / tab switches.
//
// States surfaced here: loading, populated (with click-to-expand detail),
// neutral empty, and degraded when Canon is unreachable. No fabricated data.

export type FocusedBlock =
  | 'audience'
  | 'messaging'
  | 'competitor'
  | 'channels'
  | 'region'
  | 'timeline'
  | 'objective'
  | 'budget'
  | 'kpi'
  | null;

/** Per-section fetch state, owned by the parent and passed down. */
export interface CanonRailState {
  status: 'loading' | 'ready' | 'degraded';
  /** Mapped `section_code`, or null when the focused block has no Canon section. */
  sectionCode: string | null;
  /** Section provenance — 'Canon' | 'NLP' | 'Manual' | null. */
  sourceIndicator?: CanonSourceIndicator;
  items: CanonSourceItem[];
}

interface CanonPanelProps {
  block: FocusedBlock;
  brief: Brief | null | undefined;
  /** Undefined until a section is selected and its fetch resolves. */
  canon?: CanonRailState;
}

function RailLabel({ children }: { children: ReactNode }) {
  return (
    <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-500 mb-2">
      {children}
    </p>
  );
}

function Hint({ children }: { children: ReactNode }) {
  return <p className="text-[11px] text-ink-500 leading-relaxed">{children}</p>;
}

// A single Canon source record. Clicking expands the inline detail so the
// author can evaluate the section content.
function SourceItemRow({ item }: { item: CanonSourceItem }) {
  const [open, setOpen] = useState(false);
  const hasDetail = Boolean(item.detail);
  // Only expandable rows get a real <button>; rows with no detail render as a
  // plain block so they don't look interactive to keyboard / screen-reader users.
  const rowBody = (
    <>
      <span className="min-w-0">
        <span className="block text-[12px] font-medium text-ink-900">{item.label}</span>
        {item.summary && (
          <span className="block text-[11px] text-ink-500 leading-snug">{item.summary}</span>
        )}
      </span>
      <span className="text-[9px] uppercase tracking-[0.08em] text-ink-400 shrink-0 mt-0.5">
        {item.sourceType}
      </span>
    </>
  );
  return (
    <li className="border-b border-ink-100 last:border-0 py-2">
      {hasDetail ? (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="w-full text-left flex items-start justify-between gap-2"
          aria-expanded={open}
        >
          {rowBody}
        </button>
      ) : (
        <div className="w-full flex items-start justify-between gap-2">{rowBody}</div>
      )}
      {open && item.detail && (
        <p className="mt-1.5 text-[11px] text-ink-700 leading-relaxed whitespace-pre-line">
          {item.detail}
        </p>
      )}
    </li>
  );
}

function PanelBody({ block, canon }: { block: FocusedBlock; canon?: CanonRailState }) {
  // No section selected yet — the rail invites a click (never on hover).
  if (block == null) {
    return <Hint>Click a section card to see the Canon source material that informed it.</Hint>;
  }
  // Selected, fetch not resolved yet (or in flight).
  if (!canon || canon.status === 'loading') {
    return <Hint>Loading Canon source material…</Hint>;
  }
  // Canon unreachable — degraded, not an error.
  if (canon.status === 'degraded') {
    return (
      <Hint>
        Canon is unavailable right now, so source material can&apos;t be shown. The rest of the
        brief is unaffected.
      </Hint>
    );
  }
  // Loaded but nothing backs this section — neutral empty state. The indicator
  // explains *why* it's empty: NLP => from the prompt, Manual => author-entered;
  // neither is Canon-backed.
  if (canon.items.length === 0) {
    if (canon.sourceIndicator === 'NLP') {
      return (
        <Hint>
          This section was generated from your prompt (NLP-extracted) — no Canon source material
          backs it.
        </Hint>
      );
    }
    if (canon.sourceIndicator === 'Manual') {
      return (
        <Hint>This section was entered manually — no Canon source material backs it.</Hint>
      );
    }
    return (
      <Hint>
        No Canon source material for this section — its content wasn&apos;t drawn from your
        brand&apos;s Canon data.
      </Hint>
    );
  }
  return (
    <div>
      <RailLabel>Source material · Canon</RailLabel>
      <ul>
        {canon.items.map((item, i) => (
          <SourceItemRow key={item.sourceId ?? `${item.sourceType}-${i}`} item={item} />
        ))}
      </ul>
    </div>
  );
}

export default function CanonPanel({ block, brief, canon }: CanonPanelProps) {
  return (
    <aside
      // Responsive width + overflow clamp: visible at lg+ (1024px), hidden on
      // narrow Canvas viewports.
      className="hidden lg:flex flex-col w-72 xl:w-80 2xl:w-[22rem] shrink-0 min-w-0 border-l border-ink-100 bg-white/60 overflow-y-auto overflow-x-hidden px-5 py-8"
      aria-label="Canon reference panel"
    >
      {/* Context Product stamp pinned at the top: which Brand Policy Pack drove
          the run. Renders nothing when the brief carries no stamp. */}
      <ContextProductPill contextProduct={brief?.contextProduct ?? null} />
      <PanelBody block={block} canon={canon} />
    </aside>
  );
}
