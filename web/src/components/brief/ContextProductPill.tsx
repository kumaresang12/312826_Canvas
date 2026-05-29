/**
 * ContextProductPill — RIAI-4017 surface.
 *
 * Renders the productId@version stamp the UMP agent run was bound to,
 * sourced from `Brief.contextProduct` (populated by the
 * context_product_composer LangGraph node and delivered via AG-UI
 * STATE_DELTA on `/contextProduct`).
 *
 * Returns `null` when the stamp is absent — either composer skipped
 * (no brand match, no Active pack) or the brief pre-dates RIAI-4017.
 * That keeps the panel layout clean rather than rendering a placeholder.
 *
 * Visible read (top → bottom):
 *   "CONTEXT PRODUCT"                ← small-caps section label
 *   "<pack name>"                    ← truncated, productId in title for hover
 *   "v<version>   <reason chip>"     ← mono version + tone-coded chip
 */

import type { ContextProductStamp } from '../../features/agui/types';

interface ContextProductPillProps {
  contextProduct: ContextProductStamp | null | undefined;
}

function reasonChip(reason: ContextProductStamp['resolutionReason']): {
  label: string;
  tone: 'exact' | 'wildcard' | 'fallback';
} {
  switch (reason) {
    case 'most_specific':
      return { label: 'exact match', tone: 'exact' };
    case 'wildcard_match':
      return { label: 'wildcard', tone: 'wildcard' };
    case 'less_specific':
    default:
      return { label: 'fallback', tone: 'fallback' };
  }
}

export default function ContextProductPill({ contextProduct }: ContextProductPillProps) {
  if (!contextProduct) return null;
  const { name, version, productId, resolutionReason } = contextProduct;
  const chip = reasonChip(resolutionReason);

  return (
    // role="group" so the aria-label is actually announced — a plain div
    // is a generic container that most screen readers skip even with an
    // aria-label. (Copilot review on PR #531.) <section> would also work
    // here but keeps the existing div semantics so the surrounding
    // CanonPanel's <aside> stays the only landmark in this rail.
    <div
      role="group"
      aria-label="Context Product in use for this brief run"
      className="mb-4 pb-3 border-b border-ink-100"
      data-testid="context-product-pill"
    >
      <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-500 mb-1.5">
        Context Product
      </p>
      <div className="flex items-start gap-2">
        <span
          className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-500 mt-1.5 shrink-0"
          aria-hidden="true"
        />
        <div className="min-w-0 flex-1">
          <p
            className="text-[12px] font-medium text-ink-900 leading-snug truncate"
            title={`productId: ${productId}`}
          >
            {name}
          </p>
          <div className="flex items-center gap-1.5 mt-0.5">
            <span className="text-[10px] font-mono text-ink-500">v{version}</span>
            <span
              className={
                'text-[9px] font-medium uppercase tracking-wider px-1.5 py-0.5 rounded ' +
                (chip.tone === 'exact'
                  ? 'bg-emerald-50 text-emerald-700'
                  : chip.tone === 'wildcard'
                    ? 'bg-amber-50 text-amber-700'
                    : 'bg-ink-100 text-ink-600')
              }
            >
              {chip.label}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
