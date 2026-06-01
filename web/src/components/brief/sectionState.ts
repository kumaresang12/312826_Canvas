/**
 * SectionCard state model (Wave 4b).
 *
 * Merges the A2UI backend status (`SectionStatusValue` — agent lifecycle:
 * idle | streaming | streamed | error | clarifying) with Canvas-local
 * user-driven states (editing, saving, saved, regenerating) into a single
 * `CardState` consumed by `SectionCard`.
 *
 * Backend owns agent-lifecycle states only; Canvas owns user-side
 * transitions. Keeping the two sources of truth merged here means
 * `SectionCard` consumers pass one prop instead of stitching booleans.
 *
 * See `~/code/riai/312826_ump-productmanagement/planning/a2ui-section-status-schema.md`.
 */

import type { SectionStatusValue } from '../../features/agui/types';

export type CardState =
  | 'idle'
  | 'streaming'
  | 'streamed'
  | 'editing'
  | 'saving'
  | 'saved'
  | 'regenerating'
  | 'error'
  | 'clarifying';

export interface CardStateVisual {
  /** Semantic dot colour — `SectionCard` maps to a `figma.status.*` token. */
  dot: 'idle' | 'active' | 'done' | 'warning' | 'error';
  /** Show shimmer skeleton in the card body while agent is producing content. */
  showShimmer: boolean;
  /** Show the "Saved" pill in the card header. */
  showSavedPill: boolean;
  /** Default meta string when the consumer hasn't supplied one. */
  defaultMeta?: string;
}

export const cardStateConfig: Record<CardState, CardStateVisual> = {
  idle: {
    dot: 'idle',
    showShimmer: false,
    showSavedPill: false,
  },
  streaming: {
    dot: 'active',
    showShimmer: true,
    showSavedPill: false,
    defaultMeta: 'Searching…',
  },
  streamed: {
    dot: 'done',
    showShimmer: false,
    showSavedPill: false,
  },
  editing: {
    dot: 'active',
    showShimmer: false,
    showSavedPill: false,
  },
  saving: {
    dot: 'active',
    showShimmer: false,
    showSavedPill: false,
    defaultMeta: 'Saving…',
  },
  saved: {
    dot: 'done',
    showShimmer: false,
    showSavedPill: true,
  },
  regenerating: {
    dot: 'active',
    showShimmer: true,
    showSavedPill: false,
    defaultMeta: 'Regenerating…',
  },
  error: {
    dot: 'error',
    showShimmer: false,
    showSavedPill: false,
  },
  clarifying: {
    dot: 'warning',
    showShimmer: false,
    showSavedPill: false,
  },
};

interface DeriveCardStateArgs {
  /** Latest backend-emitted A2UI status, if any. */
  backendStatus?: SectionStatusValue;
  /** User is actively editing the card body. */
  isEditing: boolean;
  /** Autosave in flight. */
  isSaving: boolean;
  /** Card has user-visible content (drives idle vs saved fallback). */
  hasContent: boolean;
  /** User clicked "Regenerate"; backend will re-emit streaming shortly. */
  isRegenerating?: boolean;
}

/**
 * Conservative precedence:
 *   editing > saving > regenerating > backend status > saved > idle.
 *
 * Rationale: user-initiated transitions outrank backend lifecycle so we
 * don't yank an edit form out from under the user when a late STATE_DELTA
 * lands. Backend status wins over a stale "saved" fallback so freshly
 * arrived agent output is reflected immediately.
 */
export function deriveCardState({
  backendStatus,
  isEditing,
  isSaving,
  hasContent,
  isRegenerating,
}: DeriveCardStateArgs): CardState {
  if (isEditing) return 'editing';
  if (isSaving) return 'saving';
  if (isRegenerating) return 'regenerating';
  if (backendStatus === 'streaming') return 'streaming';
  if (backendStatus === 'error') return 'error';
  if (backendStatus === 'clarifying') return 'clarifying';
  // RIAI-5235 (Carlo QA): a 'streamed' status means the agent produced Canon
  // suggestions for the section — NOT that the user has completed it. The
  // green "done" dot must reflect actual content (user selection / value), so
  // a streamed-but-empty card (Audience/Competitor/Channels/KPI on load) falls
  // through to idle (grey) instead of falsely showing complete. This also
  // keeps the dots consistent with the 0% progress indicator.
  if (backendStatus === 'streamed') return hasContent ? 'streamed' : 'idle';
  if (hasContent) return 'saved';
  return 'idle';
}
