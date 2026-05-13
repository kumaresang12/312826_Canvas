/** Brief domain types — mirrored from UMP API models.py and prototype types/brief.ts */

export type BriefState = 'Draft' | 'InReview' | 'Approved' | 'Locked';

export interface AudienceSegment {
  id: string;
  name: string;
  engagementRate: number;
  source: string;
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
}
