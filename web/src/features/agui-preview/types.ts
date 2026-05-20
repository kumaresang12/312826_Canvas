/**
 * AG-UI brief stream state — RIAI-4161 Layer 1 spike.
 *
 * Shape mirrors what the UMP API delivers in its STATE_SNAPSHOT and
 * subsequent STATE_DELTA events. Kept narrow on purpose: only the
 * fields the Audience block actually renders in L1.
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
