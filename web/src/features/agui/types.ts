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

export interface BriefState {
  id?: string;
  projectId?: string;
  prompt?: string;
  state?: string;
  audienceOptions: AudienceSegment[];
  competitorRefs: CompetitorRef[];
  channels: ChannelOption[];
  kpiSuggestions: KpiSuggestion[];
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
