import type { ReactNode } from 'react';
import { LuEllipsisVertical } from 'react-icons/lu';

import type { CardState, CardStateVisual } from './sectionState';
import { cardStateConfig } from './sectionState';

// Universal section-card primitive used by every block on the brief canvas
// (Objective, Budget, Audience, Competitor Context, Messaging, Channels,
// KPI, Timeline, Region). Matches Figma "Delivery V0.1" Flow rows 3-12 —
// label rail + dot + uppercase header + Canon/NLP meta + Saved pill +
// kebab, all inline at the top of the card.
//
// The 140px label-rail layout from the previous design is intentionally
// dropped: in the new design the card spans the full content width and
// the label sits inline with the meta + actions.

type Status = 'done' | 'required' | 'editing';

interface SectionCardProps {
  label: string;
  /**
   * Unified card state (Wave 4b). When provided, overrides the legacy
   * `status` + `saved` props and drives the dot colour, Saved pill, and
   * default meta string via `cardStateConfig`.
   */
  state?: CardState;
  /** @deprecated use `state` — kept as a fallback for unmigrated callers. */
  status?: Status;
  source?: 'canon' | 'nlp';
  meta?: ReactNode;
  /**
   * RIAI-5033 — secondary meta line shown after the main `meta`,
   * separated by a bullet. Used for "Last edited by …" attribution
   * on done-state cards. TODO(RIAI-3656): replace the hardcoded
   * "Last edited by Amara O." callers with `brief.lastEditedBy`
   * once the backend emits it.
   */
  attribution?: string;
  /** @deprecated use `state` — Saved pill visibility is derived from `state`. */
  saved?: boolean;
  onMenuClick?: () => void;
  /**
   * RIAI-4755 / RIAI-5278 — fire when the user SELECTS (clicks) the card, so
   * the parent can promote this block as the "focused" one and swap the
   * right-rail Canon panel content. Hover no longer triggers this: per
   * RIAI-5278 the rail must only show Canon data for the card the user
   * actively selects, never on incidental hover. Optional — defaults to no-op.
   */
  onFocus?: () => void;
  children: ReactNode;
  className?: string;
}

// Legacy status -> dot token (used only when `state` prop is absent).
const LEGACY_DOT: Record<Status, string> = {
  done: 'bg-figma-status-done',
  required: 'bg-figma-status-required',
  editing: 'bg-figma-status-editing',
};

// Semantic dot map keyed by `CardStateVisual['dot']`.
const STATE_DOT: Record<CardStateVisual['dot'], string> = {
  done: 'bg-figma-status-done',
  active: 'bg-figma-status-editing',
  warning: 'bg-figma-status-required',
  error: 'bg-figma-status-error',
  idle: 'bg-figma-text-subtle',
};

export default function SectionCard({
  label,
  state,
  status,
  source,
  meta,
  attribution,
  saved,
  onMenuClick,
  onFocus,
  children,
  className = '',
}: SectionCardProps) {
  // Dev-mode loud warning when a caller still passes the @deprecated
  // legacy props. JSDoc @deprecated is documentation-only; this surfaces
  // it in the console so new callers don't silently accumulate. Stripped
  // from prod bundles by Vite's DEV-block elimination. (Sergio review on
  // PR #486.) Tracked for removal under RIAI-3656.
  if (import.meta.env.DEV) {
    if (status !== undefined) {
      // eslint-disable-next-line no-console
      console.error(
        `[SectionCard:${label}] \`status\` is deprecated; pass \`state\` (CardState) instead.`,
      );
    }
    if (saved !== undefined) {
      // eslint-disable-next-line no-console
      console.error(
        `[SectionCard:${label}] \`saved\` is deprecated; the Saved pill is derived from \`state\`.`,
      );
    }
  }
  const visual: CardStateVisual | undefined = state ? cardStateConfig[state] : undefined;
  const dotClass = visual
    ? STATE_DOT[visual.dot]
    : LEGACY_DOT[status ?? 'editing'];
  const showSaved = visual ? visual.showSavedPill : !!saved;
  const effectiveMeta = meta ?? visual?.defaultMeta;
  // RIAI-4963 fidelity: in edit mode the card sits on a white surface (per
  // Figma edit frames) so the inputs/options read against white; the resting
  // card keeps the muted surface. Driven off the unified `editing` state
  // (with a legacy `status` fallback) so every card flips consistently.
  const isEditing = state === 'editing' || status === 'editing';
  const surface = isEditing
    ? 'bg-white border-figma-border-default'
    : 'bg-figma-surface-muted border-figma-border-subtle';

  return (
    <section
      className={`${surface} border rounded-figma-lg p-10 font-figma transition-colors ${className}`}
      onClick={onFocus}
    >
      <header className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2 text-figma-base min-w-0">
          <span className={`w-2 h-2 rounded-full flex-shrink-0 ${dotClass}`} />
          <span className="font-medium uppercase tracking-figma-tight text-figma-text-secondary">{label}</span>
          {source === 'canon' && (
            <span className="ml-1 text-figma-2xs text-figma-text-subtle">Canon</span>
          )}
          {source === 'nlp' && (
            <span className="ml-1 text-figma-2xs text-figma-text-subtle">NLP</span>
          )}
          {effectiveMeta && (
            <span className="ml-1 text-figma-2xs text-figma-text-subtle truncate">{effectiveMeta}</span>
          )}
          {attribution && (
            <>
              {effectiveMeta && (
                <span className="ml-1 text-figma-2xs text-figma-text-subtle" aria-hidden="true">
                  ·
                </span>
              )}
              <span className="ml-1 text-figma-2xs text-figma-text-subtle truncate">{attribution}</span>
            </>
          )}
        </div>
        <div className="flex items-center gap-3 flex-shrink-0">
          {showSaved && <span className="text-figma-2xs text-figma-text-muted">Saved</span>}
          {/* Copilot review on PR #517: hide the kebab entirely when no
              handler is wired (e.g. review-only mode passes
              `onMenuClick={undefined}`). Previously the button stayed
              focusable/visible but did nothing, which trapped keyboard
              and screen-reader users on a dead control. */}
          {onMenuClick && (
            <button
              type="button"
              onClick={onMenuClick}
              className="text-figma-text-subtle hover:text-figma-text-primary transition"
              aria-label="More actions"
            >
              <LuEllipsisVertical size={16} strokeWidth={1.5} />
            </button>
          )}
        </div>
      </header>
      <div>{children}</div>
    </section>
  );
}

// Centred placeholder body for a block waiting on user input.
// RIAI-4963 #10 follow-up: when `onClick` is absent (review-only mode
// after submission) the "Select to go into editing mode" hint invites
// a click the disabled button won't honour. Swap copy to "Not filled"
// so the user understands the section was simply skipped at creation
// rather than wondering why their click is dead.
export function WaitingForInput({ onClick }: { onClick?: () => void }) {
  const locked = !onClick;
  return (
    <div className="border border-figma-border-subtle rounded-figma-lg p-5 bg-transparent">
      <button
        type="button"
        onClick={onClick}
        disabled={locked}
        className="w-full flex flex-col items-center justify-center py-8 text-center transition rounded-lg disabled:cursor-default"
      >
        <p className="text-figma-xs font-medium tracking-figma-tighter text-figma-text-primary">
          {locked ? 'Not filled' : 'Waiting for input'}
        </p>
        {!locked && (
          <p className="text-figma-xs tracking-figma-tighter text-figma-text-primary mt-1">
            Select to go into editing mode
          </p>
        )}
      </button>
    </div>
  );
}
