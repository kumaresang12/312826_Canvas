/** Brief domain types — mirrored from UMP API models.py and prototype types/brief.ts */

import type { ContextProductStamp, SectionId, SectionStatus } from '../features/agui/types';

export type { ContextProductStamp };

export type BriefState = 'Draft' | 'InReview' | 'Approved' | 'Locked';

export interface AudienceSegment {
  id: string;
  name: string;
  engagementRate: number;
  source: string;
  // RIAI-4741 — optional detail fields rendered in the 3-col audience card.
  // Today (2026-05-22) stubbed client-side via DEMO_AUDIENCE_DETAIL in
  // UmpBriefEditPage.tsx. TODO(RIAI-3656): wire from Canon when the
  // audience ontology extends to carry imagery / description / metrics.
  imageUrl?: string;
  ageRange?: string;
  description?: string;
  metrics?: Array<{ label: string; value: string }>;
  primary?: boolean;
}

export interface CompetitorRef {
  id: string;
  brand: string;
  campaign: string;
  year: number;
}

export interface KpiSuggestion {
  id: string;
  name: string;
  target: string;
}

export interface ChannelOption {
  id: string;
  name: string;
  engagementRate: number;
}

export interface Brief {
  id: string;
  projectId: string;
  /**
   * Human-readable brief name (e.g. "Brand 1 Spring Skincare Campaign").
   * TODO(RIAI-3656): UMP API PR #20 follow-up — backend doesn't emit this
   * field yet. Optional so the slot is in place; when absent UI falls back
   * to extractedFields.campaign_name and then a humanised projectId.
   */
  name?: string;
  type: 'Campaign Brief' | 'Creative Brief' | 'Media Brief';
  typeConfidence: number;
  version: string;
  state: BriefState;
  prompt: string;
  budget: { amount: number; currency: string; envelope: number };
  audienceOptions: AudienceSegment[];
  selectedAudience?: string | null;
  competitorRefs: CompetitorRef[];
  competitiveContext: string;
  messaging: string;
  channels: ChannelOption[];
  selectedChannels: string[];
  kpiSuggestions: KpiSuggestion[];
  selectedKpis: string[];
  customKpis: { name: string; target: string }[];
  timeline: { launch: string; start: string; end: string };
  region: string[];
  approver: { name: string; role: string };
  objective: string;
  orchestrationLog?: { step_name: string; status: string; timestamp: string }[];
  /**
   * SC-3: set to false by UMP when the Canon enrichment service is offline.
   *
   * ⚠️  Backend dependency — no UMP branch currently returns this field
   * (checked: dev, feat/RIAI-4389, feat/RIAI-4425, feat/RIAI-4131).
   * When absent the field is undefined, which the UI treats as true (Canon available).
   * The ?canon=down URL param provides a working local-test path in the meantime.
   * Will auto-enable SC-3 API-path once UMP adds canonAvailable to the Brief model.
   *
   * UMP follow-up: add canonAvailable: bool to Brief model (models.py) and set it
   * based on a Canon health-check at brief-creation time.
   */
  canonAvailable?: boolean;
  /**
   * Wave 4b — A2UI per-section lifecycle status emitted by the agent.
   * Populated from `BriefState.sectionStatus` snapshots; optional because
   * older briefs and unmigrated sections won't carry it.
   */
  sectionStatus?: Partial<Record<SectionId, SectionStatus>>;
  /**
   * RIAI-4017 — Context Product the UMP composer node picked for this
   * run, stamped as productId@version. `null` when no Active Brand
   * Policy Pack matched the brief's scope (composer skipped or no
   * match). `undefined` when the Brief was created before RIAI-4017
   * shipped (older rows persisted to Postgres). UI hides the pill in
   * either case.
   */
  contextProduct?: ContextProductStamp | null;
  /** ISO-8601 UTC timestamp of the InReview → Approved transition (RIAI-5778). */
  approvedAt?: string | null;
}
