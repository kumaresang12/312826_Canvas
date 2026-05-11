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
  canonAvailable?: boolean;  // SC-3: false when Canon service is offline
}
