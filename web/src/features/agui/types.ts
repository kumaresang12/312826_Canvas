/**
 * AG-UI brief stream — local types (RIAI-4161).
 *
 * Shape mirrors what the UMP API delivers in its STATE_SNAPSHOT and
 * subsequent STATE_DELTA events from POST /v1/briefs:stream. Kept
 * narrow on purpose — the four collection fields are what the brief
 * edit page actually reads; the snapshot carries everything else
 * (id, prompt, budget, timeline, etc.) and the consumer casts the
 * whole object to the Canvas Brief type at the call site.
 */

export interface AudienceSegment {
  id: string;
  name: string;
  size?: number;
  description?: string;
  // RIAI-4741 — optional detail fields. Mirrors web/src/types/brief.ts.
  // TODO(RIAI-3656): UMP API doesn't surface these yet; they are stubbed
  // client-side from DEMO_AUDIENCE_DETAIL in UmpBriefEditPage.tsx.
  imageUrl?: string;
  ageRange?: string;
  metrics?: Array<{ label: string; value: string }>;
  primary?: boolean;
}

export interface CompetitorRef {
  id: string;
  name: string;
}

export interface ChannelOption {
  id: string;
  name: string;
}

export interface KpiSuggestion {
  id: string;
  label: string;
}

/**
 * A2UI section-status schema (Wave 3b).
 *
 * Mirrors `a2ui-section-status-schema.md` — closed-key set for the four
 * backend-driven sections only. The five manual sections derive their
 * state from local React + autosave and are intentionally not part of
 * this wire contract.
 */
export type SectionId = 'audience' | 'competitor' | 'channels' | 'kpi';
export type SectionStatusValue = 'idle' | 'streaming' | 'streamed' | 'error' | 'clarifying';

export interface SectionStatus {
  status: SectionStatusValue;
  agentId?: string;
  lastUpdated: string;
  errorMessage?: string;
  clarifyQuestion?: string;
}

/**
 * Context Product provenance stamp (RIAI-4017).
 *
 * Mirrors the backend `ContextProductStamp` Pydantic model. Carries the
 * `productId@version` of the Brand Policy Pack the agent run was bound
 * to, so the brief panel can render "Using: <name> v<version>" and
 * downstream consumers have a stable audit handle.
 *
 * `null` on the wire when the composer node skipped (no brand match,
 * no Active pack, canon unavailable). UI hides the pill in that case
 * rather than rendering a placeholder.
 */
export interface ContextProductStamp {
  productId: string;
  version: string;
  name: string;
  brandId?: string | null;
  marketId?: string | null;
  channelId?: string | null;
  resolutionReason: 'most_specific' | 'wildcard_match' | 'less_specific';
}

export interface BriefState {
  id?: string;
  projectId?: string;
  prompt?: string;
  state?: string;
  audienceOptions: AudienceSegment[];
  competitorRefs: CompetitorRef[];
  channels: ChannelOption[];
  kpiSuggestions: KpiSuggestion[];
  /**
   * A2UI section status — only present for backend-driven sections
   * (audience, competitor, channels, kpi). Missing entries default to
   * `idle` (or `streamed` if the field has content, per the migration
   * note in the schema spec).
   */
  sectionStatus?: Partial<Record<SectionId, SectionStatus>>;
  /**
   * Context Product picked by the UMP composer for this run (RIAI-4017).
   * `null` when no Active pack matched the brief's scope; `undefined`
   * before the STATE_DELTA carrying it arrives.
   */
  contextProduct?: ContextProductStamp | null;
}

export const EMPTY_BRIEF: BriefState = {
  audienceOptions: [],
  competitorRefs: [],
  channels: [],
  kpiSuggestions: [],
};

export interface AGUIEventLogEntry {
  id: string;
  type: string;
  timestamp: number;
  summary: string;
}
