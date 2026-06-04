export type EnterpriseMemoryTopTabId =
  | "dashboard"
  | "intelligence"
  | "governance"
  | "ask-ai";

export type EnterpriseMemorySubTabId =
  | "overview"
  | "alerts"
  | "collections"
  | "knowledge-graph";

export type EnterpriseMemoryTopTab = {
  id: EnterpriseMemoryTopTabId;
  label: string;
  showSparkle?: boolean;
};

export type EnterpriseMemorySubTab = {
  id: EnterpriseMemorySubTabId;
  label: string;
};

export type EnterpriseMemoryMetric = {
  id: string;
  label: string;
  value: string;
  delta: string;
};

export type EnterpriseMemoryTrendPoint = {
  day: string;
  value: number;
};

export type EnterpriseMemoryTrustTrendSummary = {
  current: string;
  average30d: string;
  peak: string;
  goalPercent: number;
};

export type EnterpriseMemoryQualitySeries = {
  id: string;
  label: string;
  color: string;
  points: EnterpriseMemoryTrendPoint[];
};

export type EnterpriseMemoryFreshnessSegment = {
  id: string;
  label: string;
  pct: number;
  color: string;
};

export type EnterpriseMemoryRiskTrendPoint = {
  day: string;
  value: number;
};

export type EnterpriseMemoryIngestionDay = {
  day: string;
  value: number;
};

export type EnterpriseMemoryCollectionRow = {
  id: string;
  name: string;
  documents: string;
  trust: number;
  trustTone: "teal" | "gold";
  quality: number;
  delta7d: string;
  deltaDirection: "up" | "down" | "flat";
  lastSync: string;
  bulletColor: string;
};

export type EnterpriseMemoryOverviewData = {
  title: string;
  subtitle: string;
  topTabs: EnterpriseMemoryTopTab[];
  subTabs: EnterpriseMemorySubTab[];
  metrics: EnterpriseMemoryMetric[];
  trustScoreTrend: EnterpriseMemoryTrendPoint[];
  trustScoreTrendSummary: EnterpriseMemoryTrustTrendSummary;
  collectionQualitySeries: EnterpriseMemoryQualitySeries[];
  knowledgeFreshness: {
    centerPct: number;
    segments: EnterpriseMemoryFreshnessSegment[];
    footer: string;
  };
  hallucinationRisk: {
    hallucinationRate: string;
    hallucinationDelta: string;
    piiDetections: string;
    piiSeverity: string;
    trend: EnterpriseMemoryRiskTrendPoint[];
  };
  ingestionThroughput: {
    totalLabel: string;
    days: EnterpriseMemoryIngestionDay[];
  };
  collectionHealthTable: EnterpriseMemoryCollectionRow[];
};

const TRUST_TREND_30D: EnterpriseMemoryTrendPoint[] = [
  { day: "W1", value: 82 },
  { day: "W2", value: 84 },
  { day: "W3", value: 85 },
  { day: "W4", value: 86 },
  { day: "W5", value: 87 },
  { day: "W6", value: 88 },
  { day: "W7", value: 88 },
  { day: "W8", value: 89 },
  { day: "W9", value: 89 },
  { day: "W10", value: 90 },
  { day: "W11", value: 90 },
  { day: "W12", value: 90 },
  { day: "W13", value: 91 },
  { day: "W14", value: 91 },
];

const QUALITY_WEEKS = ["W1", "W2", "W3", "W4", "W5", "W6", "W7", "W8", "W9", "W10", "W11", "W12", "W13", "W14"];

function qualityPoints(values: number[]): EnterpriseMemoryTrendPoint[] {
  return QUALITY_WEEKS.map((day, index) => ({
    day,
    value: values[index] ?? values[values.length - 1],
  }));
}

export const ENTERPRISE_MEMORY_OVERVIEW_DATA: EnterpriseMemoryOverviewData = {
  title: "Memory Overview",
  subtitle: "Enterprise knowledge health — powered by Reinvention.AI",
  topTabs: [
    { id: "dashboard", label: "Dashboard" },
    { id: "intelligence", label: "Intelligence" },
    { id: "governance", label: "Governance" },
    { id: "ask-ai", label: "Ask AI", showSparkle: true },
  ],
  subTabs: [
    { id: "overview", label: "Overview" },
    { id: "alerts", label: "Alerts" },
    { id: "collections", label: "Collections" },
    { id: "knowledge-graph", label: "Knowledge Graph" },
  ],
  metrics: [
    {
      id: "total-documents",
      label: "Total Documents",
      value: "54,831",
      delta: "↑ 6,540 this week",
    },
    {
      id: "knowledge-nodes",
      label: "Knowledge Nodes",
      value: "312K",
      delta: "↑ 8.4% vs last week",
    },
    {
      id: "active-agents",
      label: "Active Agents",
      value: "24",
      delta: "3 pending evaluation",
    },
    {
      id: "trust-score",
      label: "Trust Score",
      value: "91.3%",
      delta: "↑ 5.8pts in 30d",
    },
  ],
  trustScoreTrend: TRUST_TREND_30D,
  trustScoreTrendSummary: {
    current: "91.3%",
    average30d: "88%",
    peak: "91.3%",
    goalPercent: 90,
  },
  collectionQualitySeries: [
    {
      id: "banking",
      label: "Banking",
      color: "#46A39B",
      points: qualityPoints([78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91]),
    },
    {
      id: "technology",
      label: "Technology",
      color: "#8B7FD4",
      points: qualityPoints([82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 92, 93, 93]),
    },
    {
      id: "healthcare",
      label: "Healthcare",
      color: "#5B8FD4",
      points: qualityPoints([70, 71, 72, 73, 74, 74, 75, 76, 76, 77, 77, 78, 78, 79]),
    },
    {
      id: "legal",
      label: "Legal",
      color: "#D46B6B",
      points: qualityPoints([80, 81, 81, 82, 82, 83, 83, 84, 84, 85, 86, 86, 87, 88]),
    },
  ],
  knowledgeFreshness: {
    centerPct: 68,
    segments: [
      { id: "fresh", label: "Fresh (≤30d)", pct: 68, color: "#46A39B" },
      { id: "aging", label: "Aging (30–90d)", pct: 24, color: "#C9A227" },
      { id: "stale", label: "Stale (>90d)", pct: 8, color: "#6B7280" },
    ],
    footer: "8,432 documents refreshed in the last 7 days",
  },
  hallucinationRisk: {
    hallucinationRate: "4.2%",
    hallucinationDelta: "↓ 0.8pts vs last week",
    piiDetections: "12",
    piiSeverity: "3 high severity",
    trend: [
      { day: "Mon", value: 5.2 },
      { day: "Tue", value: 5.0 },
      { day: "Wed", value: 4.8 },
      { day: "Thu", value: 4.6 },
      { day: "Fri", value: 4.4 },
      { day: "Sat", value: 4.3 },
      { day: "Sun", value: 4.2 },
    ],
  },
  ingestionThroughput: {
    totalLabel: "6,540 documents ingested",
    days: [
      { day: "Mon", value: 720 },
      { day: "Tue", value: 840 },
      { day: "Wed", value: 910 },
      { day: "Thu", value: 1180 },
      { day: "Fri", value: 1020 },
      { day: "Sat", value: 640 },
      { day: "Sun", value: 1230 },
    ],
  },
  collectionHealthTable: [
    {
      id: "banking-finance",
      name: "Banking & Finance",
      documents: "12,441",
      trust: 94,
      trustTone: "teal",
      quality: 92,
      delta7d: "3pts",
      deltaDirection: "down",
      lastSync: "12 min ago",
      bulletColor: "#46A39B",
    },
    {
      id: "healthcare",
      name: "Healthcare",
      documents: "8,203",
      trust: 76,
      trustTone: "gold",
      quality: 77,
      delta7d: "1pts",
      deltaDirection: "up",
      lastSync: "1 hr ago",
      bulletColor: "#5B8FD4",
    },
    {
      id: "technology",
      name: "Technology",
      documents: "15,882",
      trust: 92,
      trustTone: "teal",
      quality: 92,
      delta7d: "5pts",
      deltaDirection: "up",
      lastSync: "26 min ago",
      bulletColor: "#8B7FD4",
    },
    {
      id: "legal-compliance",
      name: "Legal & Compliance",
      documents: "5,991",
      trust: 87,
      trustTone: "teal",
      quality: 88,
      delta7d: "0pts",
      deltaDirection: "flat",
      lastSync: "3 hr ago",
      bulletColor: "#D46B6B",
    },
    {
      id: "hr-talent",
      name: "HR & Talent",
      documents: "4,221",
      trust: 83,
      trustTone: "gold",
      quality: 85,
      delta7d: "4pts",
      deltaDirection: "up",
      lastSync: "8 hr ago",
      bulletColor: "#C9A227",
    },
    {
      id: "client-sabre",
      name: "Client: Sabre",
      documents: "1,862",
      trust: 89,
      trustTone: "teal",
      quality: 92,
      delta7d: "1pts",
      deltaDirection: "down",
      lastSync: "44 min ago",
      bulletColor: "#46A39B",
    },
  ],
};
 