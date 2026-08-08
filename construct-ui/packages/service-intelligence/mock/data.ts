export type Severity = "P1" | "P2" | "P3" | "P4";
export type Domain = "AMS" | "IMS";
export type Status =
  | "New"
  | "Assigned"
  | "In progress"
  | "On hold"
  | "Pending — vendor"
  | "Pending — change"
  | "SLA breached"
  | "Awaiting user"
  | "AI plan ready"
  | "Resolved"
  | "Closed"
  | "Open"
  | "Pending";

export type TicketSource = "ITSM" | "AIOps" | "Reinvention.AI";
export type TicketType5 = "AMS" | "IMS" | "Service Desk" | "EUC" | "Cross";
export type AgentAutonomy = "T1" | "T2" | "T3" | "T4";

export const AGENT_AUTONOMY_LABELS: Record<AgentAutonomy, string> = {
  T1: "T1 · Human In the Loop (HOTL)",
  T2: "T2 · Human On the Loop",
  T3: "T3 · Semi Autonomous",
  T4: "T4 · Fully Autonomous",
};

export const AGENT_AUTONOMY_DESCRIPTIONS: Record<AgentAutonomy, string> = {
  T1: "Agent recommends and prepares. A human approves every action before execution.",
  T2: "Agent executes low-risk sub-actions autonomously; escalates on uncertainty or blast-radius breach.",
  T3: "Agent acts autonomously end-to-end on approved pattern types. Notifies rather than seeks approval.",
  T4: "Agent acts, learns and adapts within policy. Contributes new patterns back to the Marketplace.",
};

export interface TimelineEntry {
  ts: string;
  text: string;
  author?: string;
  team?: string;
  level?: "L1" | "L2" | "L3";
  kind?: "Work notes" | "Field changes" | "Comment" | "System" | "Field visit";
}

export type TicketCategory = "Incident" | "Service Request" | "EUC";

export interface FieldVisit {
  id: string;
  date: string;
  engineer: string;
  site: string;
  travelMins: number;
  durationMins: number;
  parts?: { sku: string; qty: number }[];
  actions: string;
  outcome: "Resolved" | "Replaced" | "Escalated" | "Follow-up needed";
  endUserName?: string;
  signed?: boolean;
}

export interface DeviceContext {
  hostname: string;
  model: string;
  assetTag: string;
  location: string;
  endUser: string;
  os?: string;
}

export interface Ticket {
  id: string;
  title: string;
  domain: Domain;
  severity: Severity;
  sla: string;
  slaState: "danger" | "warn" | "ok";
  owner: string;
  ownerInitials: string;
  ownerRole: string;
  aiFinding: string;
  confidence: number;
  app: string;
  appSub: string;
  status: Status;
  completion: number;
  raisedAt: string;          // display, e.g. "13 May 2026, 11:04"
  timeSince: string;         // humanized, e.g. "2h 14m"
  lastUpdatedTime: string;
  lastUpdatedDate: string;
  detail: {
    summary: string;
    rootCause: string;
    suggestedFix: string;
    symptoms: string[];
    timeline: TimelineEntry[];
  };
  // Optional ServiceNow-style detail fields
  source?: string;
  affectedUsers?: string;
  errorType?: string;
  linkedChanges?: string[];
  assignmentGroup?: string;
  category?: string;
  subcategory?: string;
  configurationItem?: string;
  businessService?: string;
  channel?: string;
  contactType?: string;
  openedBy?: string;
  // New fields for Phase 1 enhancements
  slaMinutesRemaining?: number;       // negative => breached
  ticketSource?: TicketSource;
  aiPlanReady?: boolean;
  recurrenceCount?: number;           // since resolution (for Completed view)
  timeToResolve?: string;             // e.g. "1d 0h"
  resolutionMethod?: "AI-assisted" | "Runbook-executed" | "Human-only";
  // Expanded tower categorization (AMS, IMS, Service Desk, EUC, Cross)
  ticketType?: TicketType5;
  // Autonomy tier of the agent currently handling this ticket
  agentAutonomy?: AgentAutonomy;
  // Optional categorical label (Incident / Service Request / EUC) — derived for legacy items
  categoryKind?: TicketCategory;
  // EUC field-visit context
  device?: DeviceContext;
  fieldVisits?: FieldVisit[];
}

export const TICKETS: Ticket[] = [
  {
    id: "INC0010052", title: "Goods receipt posting failure",
    domain: "AMS", severity: "P2", sla: "1h 22m", slaState: "danger",
    owner: "Amira Hassan", ownerInitials: "AH", ownerRole: "L2 Service engineer",
    aiFinding: "GL mapping missing — fix ready", confidence: 0.87,
    app: "SAP Concur", appSub: "SAP", status: "SLA breached", completion: 85,
    raisedAt: "13 May 2026, 11:04", timeSince: "3h 30m",
    lastUpdatedTime: "04:33:06", lastUpdatedDate: "2026-05-13",
    source: "ServiceNow", affectedUsers: "~180 EMEA",
    errorType: "Intermittent · 35% failure rate",
    linkedChanges: ["CHG0044092", "CHG0044087"],
    assignmentGroup: "L2 SAP Basis & Operations",
    category: "Application", subcategory: "Finance — GR/IR posting",
    configurationItem: "SAP Concur EU10", businessService: "Finance Operations",
    channel: "Automated alert", contactType: "AIOps",
    openedBy: "ServiceNow AIOps",
    detail: {
      summary: "GR/IR posting failing for EMEA procurement after OB40 table update.",
      rootCause: "Missing GL determination for cost centre CC-EMEA-042. Downstream postings rejected with M7 312. Issue isolated to plant EU10 / storage location 0001.",
      suggestedFix: "Add missing GL entry in OB40, then reprocess queued postings via SM35.",
      symptoms: [
        "GR posting fails with error M7 312 — Movement type 101 not permitted",
        "Affected plant EU10, storage location 0001 across EMEA",
        "Queue depth on SM35 growing — currently 142 stuck items",
        "Procurement team blocked on PO receipts",
      ],
      timeline: [
        { ts: "13 May 2026, 11:04", text: "P2 auto-detected from SAP error rate spike", author: "ServiceNow", team: "AIOps", level: "L1", kind: "System" },
        { ts: "13 May 2026, 11:05", text: "AI matched pattern from INC0009871 — 92% confidence", author: "Reinvention.AI", team: "AI Assist", level: "L1", kind: "Work notes" },
        { ts: "13 May 2026, 11:18", text: "Acknowledged, investigating OB40 mapping", author: "Amira Hassan", team: "SAP Basis & Operations", level: "L2", kind: "Comment" },
        { ts: "13 May 2026, 13:42", text: "Assigned to SAP Basis & Operations team", author: "Marcus Brennan", team: "Service Desk", level: "L1", kind: "Field changes" },
        { ts: "13 May 2026, 14:10", text: "Draft fix prepared — pending change approval", author: "Amira Hassan", team: "SAP Basis & Operations", level: "L2", kind: "Work notes" },
      ],
    },
  },
  {
    id: "INC0010053", title: "Salesforce workflow automation failure",
    domain: "AMS", severity: "P3", sla: "6h 20m", slaState: "ok",
    owner: "Amira Hassan", ownerInitials: "AH", ownerRole: "L2 Service engineer",
    aiFinding: "Flow version conflict suspected", confidence: 0.55,
    app: "Salesforce", appSub: "CRM", status: "In progress", completion: 60,
    raisedAt: "13 May 2026, 07:30", timeSince: "7h 04m",
    lastUpdatedTime: "04:33:06", lastUpdatedDate: "2026-05-13",
    detail: {
      summary: "Lead routing flow failing intermittently for inbound leads from web-to-lead.",
      rootCause: "Flow version conflict after API upgrade to v58. v55 references still active in 2 record-triggered flows.",
      suggestedFix: "Roll back affected flow to v55 reference, re-publish.",
      symptoms: [
        "Lead routing rules misfiring approximately 8% of submissions",
        "Round-robin assignment skipping certain reps",
        "Error logged: 'FLOW_ELEMENT_ERROR — version mismatch'",
      ],
      timeline: [
        { ts: "13 May 2026, 07:30", text: "P3 raised by client support", author: "ServiceNow", team: "AIOps", level: "L1", kind: "System" },
        { ts: "13 May 2026, 08:12", text: "Triaged, identified flow version mismatch", author: "Amira Hassan", team: "Salesforce CoE", level: "L2", kind: "Work notes" },
      ],
    },
  },
  {
    id: "INC0010054", title: "SAP Concur expense workflow exception",
    domain: "AMS", severity: "P3", sla: "5h 10m", slaState: "ok",
    owner: "Amira Hassan", ownerInitials: "AH", ownerRole: "L2 Service engineer",
    aiFinding: "Investigating", confidence: 0.45,
    app: "SAP Concur", appSub: "SAP", status: "Assigned", completion: 40,
    raisedAt: "13 May 2026, 09:00", timeSince: "5h 34m",
    lastUpdatedTime: "04:33:06", lastUpdatedDate: "2026-05-13",
    detail: {
      summary: "Workflow exception during expense submission for travel category.",
      rootCause: "Pending analysis. Engineer reviewing application logs.",
      suggestedFix: "Engineer reviewing logs.",
      symptoms: [
        "Users unable to submit travel expense reports",
        "Error: 'Approval workflow could not be initiated'",
      ],
      timeline: [
        { ts: "13 May 2026, 09:00", text: "Ticket raised", author: "ServiceNow", team: "Service Desk", level: "L1", kind: "System" },
      ],
    },
  },
  {
    id: "INC0010055", title: "MuleSoft API gateway 504 errors",
    domain: "IMS", severity: "P3", sla: "8h 10m", slaState: "ok",
    owner: "Priya Nair", ownerInitials: "PN", ownerRole: "L2 Infra engineer",
    aiFinding: "Upstream timeout on ERP connector", confidence: 0.84,
    app: "MuleSoft", appSub: "Integration", status: "AI plan ready", completion: 25,
    raisedAt: "13 May 2026, 06:10", timeSince: "8h 24m",
    lastUpdatedTime: "06:10:00", lastUpdatedDate: "2026-05-13",
    detail: {
      summary: "504 timeouts on /erp/orders endpoint, ~3% of calls failing.",
      rootCause: "ERP connector default timeout 15s. Downstream SAP RFC averaging 18s under peak load.",
      suggestedFix: "Increase connector timeout to 30s, add circuit breaker.",
      symptoms: [
        "Approximately 3% of /erp/orders requests timing out",
        "Latency P95 at 17.4s vs 4s baseline",
        "Affects partner order ingestion",
      ],
      timeline: [
        { ts: "13 May 2026, 06:10", text: "Threshold breached", author: "Datadog", team: "AIOps", level: "L1", kind: "System" },
        { ts: "13 May 2026, 06:42", text: "Connector timeout identified as root cause", author: "Priya Nair", team: "Integration Platform", level: "L2", kind: "Work notes" },
      ],
    },
  },
  {
    id: "INC0010058", title: "Oracle EBS AP invoice processing error",
    domain: "AMS", severity: "P2", sla: "2h 05m", slaState: "warn",
    owner: "Rajan Mehta", ownerInitials: "RM", ownerRole: "L3 Service engineer",
    aiFinding: "Duplicate vendor master blocking posting", confidence: 0.72,
    app: "Oracle EBS", appSub: "ERP", status: "In progress", completion: 55,
    raisedAt: "13 May 2026, 08:42", timeSince: "5h 52m",
    lastUpdatedTime: "08:42:11", lastUpdatedDate: "2026-05-13",
    detail: {
      summary: "Invoice batch failing on vendor validation step.",
      rootCause: "Duplicate vendor master created during last Ariba sync.",
      suggestedFix: "Deactivate duplicate vendor, reprocess via AP_INVOICES_INTERFACE.",
      symptoms: [
        "Invoice batch INV-2026-0513-EU stuck in validation",
        "Vendor 'Catalent Logistics' present twice with different IDs",
        "AP team unable to release 230 invoices",
      ],
      timeline: [
        { ts: "13 May 2026, 08:42", text: "P2 raised via ServiceNow", author: "ServiceNow", team: "Service Desk", level: "L1", kind: "System" },
        { ts: "13 May 2026, 09:18", text: "Duplicate vendor confirmed in AP_SUPPLIERS", author: "Rajan Mehta", team: "Oracle EBS Support", level: "L3", kind: "Work notes" },
      ],
    },
  },
  {
    id: "INC0010061", title: "F5 disk I/O threshold exceeded",
    domain: "IMS", severity: "P2", sla: "2h 41m", slaState: "warn",
    owner: "Priya Nair", ownerInitials: "PN", ownerRole: "L2 Infra engineer",
    aiFinding: "Log rotation misconfiguration — runbook ready", confidence: 0.91,
    app: "F5 Load Bal.", appSub: "Network", status: "Pending — change", completion: 70,
    raisedAt: "13 May 2026, 09:55", timeSince: "4h 39m",
    lastUpdatedTime: "09:55:00", lastUpdatedDate: "2026-05-13",
    detail: {
      summary: "F5 BIG-IP disk at 94%. logrotate config reset after firmware update.",
      rootCause: "logrotate misconfigured (weekly, no size cap) following CHG0041203.",
      suggestedFix: "Clear stale logs (>7d), update logrotate to daily/500M/rotate 14.",
      symptoms: [
        "/var partition at 94% utilisation",
        "Zabbix high-disk alerts every 5 min",
        "Risk of management plane disruption if breach 98%",
      ],
      timeline: [
        { ts: "13 May 2026, 09:55", text: "Zabbix alert: /var at 94%", author: "Zabbix", team: "AIOps", level: "L1", kind: "System" },
        { ts: "13 May 2026, 10:14", text: "On hold — awaiting change window approval", author: "Priya Nair", team: "Network Operations", level: "L2", kind: "Field changes" },
      ],
    },
  },
  {
    id: "INC0010064", title: "Workday integration sync delay",
    domain: "AMS", severity: "P4", sla: "1d 4h", slaState: "ok",
    owner: "Rajan Mehta", ownerInitials: "RM", ownerRole: "L3 Service engineer",
    aiFinding: "Queue backlog clearing automatically", confidence: 0.78,
    app: "Workday", appSub: "HCM", status: "New", completion: 10,
    raisedAt: "13 May 2026, 11:20", timeSince: "3h 14m",
    lastUpdatedTime: "11:20:00", lastUpdatedDate: "2026-05-13",
    detail: {
      summary: "HCM → SAP sync delayed by 45 min.",
      rootCause: "Connector queue backlog after maintenance.",
      suggestedFix: "Monitor — backlog draining at expected rate.",
      symptoms: [
        "New hires not reflected in SAP for ~45 min",
        "Queue depth trending down (was 1,200, now 380)",
      ],
      timeline: [
        { ts: "13 May 2026, 11:20", text: "Backlog detected", author: "Workday Connector", team: "AIOps", level: "L1", kind: "System" },
      ],
    },
  },
  // Resolved tickets for Completed sub-tab
  {
    id: "INC0010041", title: "ServiceNow CMDB sync failure",
    domain: "IMS", severity: "P3", sla: "Met", slaState: "ok",
    owner: "Priya Nair", ownerInitials: "PN", ownerRole: "L2 Infra engineer",
    aiFinding: "API credentials expired — auto-renewed", confidence: 0.94,
    app: "ServiceNow", appSub: "ITSM", status: "Resolved", completion: 100,
    raisedAt: "12 May 2026, 14:20", timeSince: "1d 0h",
    lastUpdatedTime: "16:05:00", lastUpdatedDate: "2026-05-12",
    detail: {
      summary: "CMDB integration polling job failing on auth.",
      rootCause: "Service account credential rotated by policy, integration not updated.",
      suggestedFix: "Rotate credentials in vault and restart integration scheduler.",
      symptoms: [
        "CMDB items not refreshing for 3 hours",
        "Auth 401 on /api/now/table",
      ],
      timeline: [
        { ts: "12 May 2026, 14:20", text: "Failure detected", author: "ServiceNow", team: "AIOps", level: "L1", kind: "System" },
        { ts: "12 May 2026, 16:05", text: "Credentials rotated, scheduler restarted — resolved", author: "Priya Nair", team: "Service Management Centre", level: "L2", kind: "Work notes" },
      ],
    },
  },
  {
    id: "INC0010039", title: "Coupa SSO login intermittent",
    domain: "AMS", severity: "P3", sla: "Met", slaState: "ok",
    owner: "Amira Hassan", ownerInitials: "AH", ownerRole: "L2 Service engineer",
    aiFinding: "Azure AD token lifetime mismatch", confidence: 0.81,
    app: "Coupa", appSub: "Procurement", status: "Resolved", completion: 100,
    raisedAt: "12 May 2026, 09:10", timeSince: "1d 5h",
    lastUpdatedTime: "13:45:00", lastUpdatedDate: "2026-05-12",
    detail: {
      summary: "Users intermittently redirected back to login after SSO.",
      rootCause: "Token lifetime mismatch between Azure AD policy and Coupa session config.",
      suggestedFix: "Align Coupa session timeout to AAD conditional access policy.",
      symptoms: [
        "Users report login loops after lunch break",
        "Session expiry events spiking in Azure logs",
      ],
      timeline: [
        { ts: "12 May 2026, 09:10", text: "Raised by IT helpdesk", author: "ServiceNow", team: "Service Desk", level: "L1", kind: "System" },
        { ts: "12 May 2026, 13:45", text: "Session timeout aligned — verified by 5 users", author: "Amira Hassan", team: "Identity Operations", level: "L2", kind: "Work notes" },
      ],
    },
  },
  {
    id: "INC0010031", title: "Azure AD conditional access policy regression",
    domain: "IMS", severity: "P2", sla: "Met", slaState: "ok",
    owner: "Rajan Mehta", ownerInitials: "RM", ownerRole: "L3 Service engineer",
    aiFinding: "Policy precedence corrected", confidence: 0.89,
    app: "Azure AD", appSub: "Identity", status: "Resolved", completion: 100,
    raisedAt: "11 May 2026, 18:00", timeSince: "1d 20h",
    lastUpdatedTime: "21:30:00", lastUpdatedDate: "2026-05-11",
    detail: {
      summary: "New CA policy blocked a subset of contractor accounts.",
      rootCause: "Group exclusion ordering caused precedence flip after policy edit.",
      suggestedFix: "Re-order group exclusions; document policy change in CAB.",
      symptoms: [
        "Contractors locked out of SharePoint and Teams",
        "Helpdesk volume +30% overnight",
      ],
      timeline: [
        { ts: "11 May 2026, 18:00", text: "Multiple lockout tickets triaged into incident", author: "Service Desk", team: "Service Desk", level: "L1", kind: "System" },
        { ts: "11 May 2026, 21:30", text: "Policy ordering fixed, lockouts cleared", author: "Rajan Mehta", team: "Identity Operations", level: "L3", kind: "Work notes" },
      ],
    },
  },
];

// Phase 1: enrich seed tickets with SLA countdown, source, AI plan readiness, completed-view metadata.
const TICKET_ENRICH: Record<string, Partial<Ticket>> = {
  INC0010052: { slaMinutesRemaining: -32,  ticketSource: "AIOps",          aiPlanReady: true, ticketType: "AMS",          agentAutonomy: "T2" },
  INC0010053: { slaMinutesRemaining: 380,  ticketSource: "ITSM",                              ticketType: "AMS",          agentAutonomy: "T3" },
  INC0010054: { slaMinutesRemaining: 310,  ticketSource: "ITSM",                              ticketType: "Service Desk", agentAutonomy: "T4" },
  INC0010055: { slaMinutesRemaining: 490,  ticketSource: "AIOps",          aiPlanReady: true, ticketType: "Cross",        agentAutonomy: "T2" },
  INC0010058: { slaMinutesRemaining: 125,  ticketSource: "Reinvention.AI",                    ticketType: "AMS",          agentAutonomy: "T3" },
  INC0010061: { slaMinutesRemaining: 161,  ticketSource: "AIOps",          aiPlanReady: true, ticketType: "IMS",          agentAutonomy: "T1" },
  INC0010064: { slaMinutesRemaining: 1680, ticketSource: "AIOps",                             ticketType: "EUC",          agentAutonomy: "T1" },
  INC0010041: { ticketSource: "AIOps",          timeToResolve: "1h 45m", resolutionMethod: "AI-assisted",     recurrenceCount: 0, ticketType: "IMS",          agentAutonomy: "T1" },
  INC0010039: { ticketSource: "ITSM",           timeToResolve: "4h 35m", resolutionMethod: "Human-only",       recurrenceCount: 3, ticketType: "Service Desk", agentAutonomy: "T4" },
  INC0010031: { ticketSource: "Reinvention.AI", timeToResolve: "3h 30m", resolutionMethod: "Runbook-executed", recurrenceCount: 0, ticketType: "IMS",          agentAutonomy: "T2" },
};
TICKETS.forEach((t) => Object.assign(t, TICKET_ENRICH[t.id] ?? {}));


const STATUS_TONE: Record<Status, string> = {
  "New": "bg-sky-50 text-sky-700 border-sky-200",
  "Assigned": "bg-blue-50 text-blue-700 border-blue-200",
  "In progress": "bg-teal-50 text-teal-700 border-teal-200",
  "On hold": "bg-slate-50 text-slate-700 border-slate-200",
  "Pending — vendor": "bg-violet-50 text-violet-700 border-violet-200",
  "Pending — change": "bg-indigo-50 text-indigo-700 border-indigo-200",
  "SLA breached": "bg-rose-50 text-rose-700 border-rose-200",
  "Awaiting user": "bg-amber-50 text-amber-700 border-amber-200",
  "AI plan ready": "bg-teal-50 text-teal-700 border-teal-200",
  "Resolved": "bg-emerald-50 text-emerald-700 border-emerald-200",
  "Closed": "bg-slate-50 text-slate-600 border-slate-200",
  "Open": "bg-amber-50 text-amber-700 border-amber-200",
  "Pending": "bg-violet-50 text-violet-700 border-violet-200",
};
const STATUS_DOT: Record<Status, string> = {
  "New": "bg-sky-500",
  "Assigned": "bg-blue-500",
  "In progress": "bg-teal-500",
  "On hold": "bg-slate-500",
  "Pending — vendor": "bg-violet-500",
  "Pending — change": "bg-indigo-500",
  "SLA breached": "bg-rose-500",
  "Awaiting user": "bg-amber-500",
  "AI plan ready": "bg-teal-500",
  "Resolved": "bg-emerald-500",
  "Closed": "bg-slate-400",
  "Open": "bg-amber-500",
  "Pending": "bg-violet-500",
};
export const statusTone = (s: Status) => STATUS_TONE[s];
export const statusDot = (s: Status) => STATUS_DOT[s];

export const domainTone = (d: Domain) =>
  d === "AMS"
    ? "bg-sky-50 text-sky-700 border-sky-200"
    : "bg-violet-50 text-violet-700 border-violet-200";

export const severityTone = (s: Severity) => {
  if (s === "P1" || s === "P2") return "bg-rose-50 text-rose-700 border-rose-200";
  if (s === "P3") return "bg-amber-50 text-amber-700 border-amber-200";
  return "bg-slate-50 text-slate-700 border-slate-200";
};

export const confidenceTone = (pct: number) => {
  if (pct >= 85) return "text-emerald-600";
  if (pct >= 70) return "text-amber-600";
  return "text-rose-600";
};

export const LIVE_STATUSES: Status[] = [
  "New", "Assigned", "In progress", "On hold",
  "Pending — vendor", "Pending — change", "SLA breached", "Awaiting user",
  "AI plan ready", "Open", "Pending",
];

export interface AppHealth { name: string; status: "ok" | "low" | "med" | "high"; openLabel: string; openCount?: number; slaProximityMinutes?: number; businessService?: string; }
export const APP_HEALTH: AppHealth[] = [
  { name: "SAP Concur",    status: "high", openLabel: "3 P2",   openCount: 3, slaProximityMinutes: 82,  businessService: "Finance Operations" },
  { name: "Oracle EBS",    status: "high", openLabel: "2 P1",   openCount: 2, slaProximityMinutes: 35,  businessService: "Procurement" },
  { name: "F5 Load Bal.",  status: "high", openLabel: "1 P1",   openCount: 1, slaProximityMinutes: -10, businessService: "Network Edge" },
  { name: "SAP ECC",       status: "med",  openLabel: "4 open", openCount: 4, slaProximityMinutes: 180, businessService: "Finance Operations" },
  { name: "Ariba",         status: "med",  openLabel: "3 open", openCount: 3, slaProximityMinutes: 240, businessService: "Procurement" },
  { name: "MuleSoft",      status: "med",  openLabel: "3 open", openCount: 3, slaProximityMinutes: 320, businessService: "Integration Platform" },
  { name: "Salesforce",    status: "low",  openLabel: "2 open", openCount: 2, slaProximityMinutes: 500, businessService: "Sales Operations" },
  { name: "Boomi",         status: "low",  openLabel: "2 open", openCount: 2, slaProximityMinutes: 600, businessService: "Integration Platform" },
  { name: "ServiceNow",    status: "low",  openLabel: "1 open", openCount: 1, slaProximityMinutes: 720, businessService: "ITSM Core" },
  { name: "Azure AD",      status: "low",  openLabel: "1 open", openCount: 1, slaProximityMinutes: 700, businessService: "Identity" },
  { name: "Confluence",    status: "low",  openLabel: "1 open", openCount: 1, slaProximityMinutes: 900, businessService: "Collaboration" },
  { name: "Workday",       status: "ok",   openLabel: "0 open", openCount: 0, slaProximityMinutes: 9999, businessService: "HR Operations" },
  { name: "SuccessFactors",status: "ok",   openLabel: "0 open", openCount: 0, slaProximityMinutes: 9999, businessService: "HR Operations" },
  { name: "Coupa",         status: "ok",   openLabel: "0 open", openCount: 0, slaProximityMinutes: 9999, businessService: "Procurement" },
  { name: "Jira",          status: "ok",   openLabel: "0 open", openCount: 0, slaProximityMinutes: 9999, businessService: "Dev Tooling" },
  { name: "Power BI",      status: "ok",   openLabel: "0 open", openCount: 0, slaProximityMinutes: 9999, businessService: "Analytics" },
  { name: "Informatica",   status: "ok",   openLabel: "0 open", openCount: 0, slaProximityMinutes: 9999, businessService: "Integration Platform" },
  { name: "Snowflake",     status: "ok",   openLabel: "0 open", openCount: 0, slaProximityMinutes: 9999, businessService: "Analytics" },
];

export interface ChangeRisk {
  id: string;
  title: string;
  application: string;
  appSub: string;
  scheduledTime: string;
  scheduledDate: string;
  probability: number;
  level: "high" | "medium" | "low";
  deployer: string;
  deployerInitials: string;
  deployerRole: string;
  deployerLoad?: "free" | "busy" | "overloaded";
  scope: string;
  similar: { id: string; date: string; note: string }[];
  recommendation: string;
  // Phase 1 enrichments
  probabilityReasoning?: { factor: string; weight: number }[];
  aiOneLiner?: string;
  collidesWith?: string[]; // change IDs that overlap on CI / time window
}

export const CHANGES: ChangeRisk[] = [
  {
    id: "CHG0044102", title: "SAP Concur fiscal year config update",
    application: "SAP Concur", appSub: "SAP",
    scheduledTime: "22:00", scheduledDate: "2026-05-13",
    probability: 0.78, level: "high",
    deployer: "Rajan Mehta", deployerInitials: "RM", deployerRole: "L3 Service engineer",
    scope: "Modifies fiscal period determination tables and GL account assignment.",
    similar: [
      { id: "INC0010052", date: "13 May", note: "Same table type, CC-EMEA-042 omitted → P2" },
      { id: "INC0009871", date: "28 Apr", note: "Fiscal period update, missing GL entry → P2" },
    ],
    recommendation: "Run GL account validation script pre-deploy. Est. 15 min.",
  },
  {
    id: "CHG0044108", title: "F5 BIG-IP firmware upgrade v17.1.0",
    application: "F5 Load Bal.", appSub: "Network",
    scheduledTime: "01:00", scheduledDate: "2026-05-14",
    probability: 0.62, level: "medium",
    deployer: "Priya Nair", deployerInitials: "PN", deployerRole: "L2 Infra engineer",
    scope: "Firmware update — historically resets logrotate config.",
    similar: [
      { id: "INC0010061", date: "13 May", note: "Firmware reset logrotate → P2" },
    ],
    recommendation: "Add logrotate compliance check to post-deploy runbook.",
  },
  {
    id: "CHG0044115", title: "Salesforce Flow API version upgrade",
    application: "Salesforce", appSub: "CRM",
    scheduledTime: "18:00", scheduledDate: "2026-05-15",
    probability: 0.28, level: "low",
    deployer: "Amira Hassan", deployerInitials: "AH", deployerRole: "L2 Service engineer",
    scope: "Salesforce Flow API v55 → v58 upgrade.",
    similar: [{ id: "INC0010053", date: "Today", note: "P3 flow version conflict" }],
    recommendation: "Low risk. Proceed as planned. Monitor for 1 hr post-deploy.",
  },
  {
    id: "CHG0044120", title: "Oracle EBS quarterly patch bundle",
    application: "Oracle EBS", appSub: "ERP",
    scheduledTime: "20:00", scheduledDate: "2026-05-16",
    probability: 0.55, level: "medium",
    deployer: "Rajan Mehta", deployerInitials: "RM", deployerRole: "L3 Service engineer",
    scope: "EBS 12.2.11 patch bundle including AP, AR, GL modules.",
    similar: [{ id: "INC0010058", date: "13 May", note: "AP vendor master duplication" }],
    recommendation: "Validate vendor master sync before deploy.",
  },
];

// Enrich changes with AI reasoning weights, one-line recos, deployer load, collisions.
const CHANGE_ENRICH: Record<string, Partial<ChangeRisk>> = {
  CHG0044102: {
    aiOneLiner: "High chance this change will cause an incident — act before deployment.",
    deployerLoad: "busy",
    probabilityReasoning: [
      { factor: "Similar change type", weight: 40 },
      { factor: "Same application (SAP Concur)", weight: 30 },
      { factor: "Same deployer", weight: 20 },
      { factor: "Concurrent changes", weight: 10 },
    ],
    collidesWith: ["CHG0044120"],
  },
  CHG0044108: {
    aiOneLiner: "Medium risk — known logrotate regression. Add post-deploy guard.",
    deployerLoad: "free",
    probabilityReasoning: [
      { factor: "Past firmware regressions", weight: 55 },
      { factor: "Same application", weight: 30 },
      { factor: "Off-hours window", weight: 15 },
    ],
  },
  CHG0044115: {
    aiOneLiner: "Low risk — proceed. Monitor for 1h post-deploy.",
    deployerLoad: "free",
    probabilityReasoning: [
      { factor: "Similar past changes succeeded", weight: 70 },
      { factor: "API version delta small", weight: 30 },
    ],
  },
  CHG0044120: {
    aiOneLiner: "Medium risk — vendor master drift seen post-patch. Validate first.",
    deployerLoad: "overloaded",
    probabilityReasoning: [
      { factor: "Quarterly patch coverage", weight: 50 },
      { factor: "Past AP regressions", weight: 35 },
      { factor: "Same deployer load", weight: 15 },
    ],
    collidesWith: ["CHG0044102"],
  },
};
CHANGES.forEach((c) => Object.assign(c, CHANGE_ENRICH[c.id] ?? {}));

export type RunbookLifecycle = "Draft" | "Under review" | "Validated" | "Deprecated";

export interface Runbook {
  id: string;
  title: string;
  domain: Domain;
  source: string;
  rootCause: string;
  fixTime: string;
  validatedBy: string;
  validatedAt?: string;
  lastUsed?: string;
  used: number;
  successRate: number;
  successDenominator?: number;
  lifecycle?: RunbookLifecycle;
  trigger?: string;       // "Use when..." line
  matchConfidence?: number; // AI match confidence for new tickets, %
  generatedFrom?: string[]; // source incident IDs
  steps: { title: string; detail?: string; kb?: string }[];
  application?: string;
  tower?: "AMS" | "IMS" | "EUC" | "IT";
  // v2 enrichments (Runbooks module)
  blast?: "Application" | "Business unit" | "Department" | "Infrastructure";
  version?: number;
  confFactors?: { label: string; pct: number }[];
  relatedKB?: { title: string; meta: string }[];
  reviewNote?: string; // shown when Under review
  description?: string; // short subtitle used on cards
  longDescription?: {
    overview: string[];
    whenToUse: string[];
    underTheHood: string[];
    impactAndBlastRadius: string[];
    afterItRuns: string[];
  }; // structured long-form description shown on the detail page (5 bullets per section)

}

export const RUNBOOKS: Runbook[] = [
  {
    id: "RB-AMS-201", title: "GL account determination failure — SAP Concur GR/IR posting",
    domain: "AMS", source: "AI-generated from INC0010052",
    rootCause: "Missing GL determination entry for a cost centre after OB40 table update.",
    fixTime: "~25 min", validatedBy: "Amira Hassan", used: 1, successRate: 100,
    successDenominator: 1,
    validatedAt: "13 May 2026", lastUsed: "13 May 2026", lifecycle: "Validated",
    trigger: "Use when: GR/IR posting fails with error M7 312 after an OB40 configuration change.",
    matchConfidence: 87,
    generatedFrom: ["INC0010052", "INC0009871"],
    application: "SAP Concur", tower: "AMS",
    steps: [
      { title: "Add missing GL entry in OB40", detail: "Chart / Transaction key / Cost centre / GL account" },
      { title: "Reprocess queued postings via SM35", detail: "Background mode, errors-only." },
      { title: "Verify error rate <1% and queue depth <50" },
    ],
  },
  {
    id: "RB-INFRA-042", title: "F5 BIG-IP disk I/O — log rotation fix",
    domain: "IMS", source: "AI-generated from INC0010061",
    rootCause: "logrotate misconfiguration (weekly, no size cap). Reset by firmware updates.",
    fixTime: "~20 min", validatedBy: "Priya Nair", used: 47, successRate: 100,
    successDenominator: 47,
    validatedAt: "02 Apr 2026", lastUsed: "13 May 2026", lifecycle: "Validated",
    trigger: "Use when: F5 /var partition >85% within 14 days of a firmware update.",
    matchConfidence: 94,
    generatedFrom: ["INC0010061", "INC0009244", "INC0008711"],
    application: "F5 Load Bal.", tower: "IMS",
    steps: [
      { title: "Clear stale logs older than 7 days", detail: "find /var/log/ltm -mtime +7 -delete && df -h /var" },
      { title: "Fix logrotate: daily / size 500M / rotate 14" },
      { title: "Verify disk <85% in Zabbix" },
    ],
  },
  {
    id: "RB-AMS-188", title: "Oracle EBS — duplicate vendor master cleanup",
    domain: "AMS", source: "AI-generated from INC0010058",
    rootCause: "Ariba sync occasionally creates duplicate vendor records.",
    fixTime: "~15 min", validatedBy: "Rajan Mehta", used: 19, successRate: 95,
    successDenominator: 20,
    validatedAt: "21 Mar 2026", lastUsed: "10 May 2026", lifecycle: "Validated",
    trigger: "Use when: AP_INVOICES_INTERFACE batch fails on vendor validation after Ariba sync.",
    matchConfidence: 81,
    generatedFrom: ["INC0010058", "INC0009612"],
    application: "Oracle EBS", tower: "AMS",
    steps: [
      { title: "Identify duplicates via AP_SUPPLIERS lookup" },
      { title: "Deactivate the duplicate vendor" },
      { title: "Reprocess via AP_INVOICES_INTERFACE" },
    ],
  },
  {
    id: "RB-IMS-077", title: "Azure AD conditional access — group precedence fix",
    domain: "IMS", source: "AI-generated from INC0010031",
    rootCause: "Group exclusion ordering causes precedence flip after policy edits.",
    fixTime: "~10 min", validatedBy: "Rajan Mehta", used: 8, successRate: 100,
    successDenominator: 8,
    validatedAt: "11 May 2026", lastUsed: "11 May 2026", lifecycle: "Validated",
    trigger: "Use when: contractor accounts blocked after CA policy edit.",
    matchConfidence: 89,
    generatedFrom: ["INC0010031"],
    application: "Azure AD", tower: "IMS",
    steps: [
      { title: "Re-order group exclusions", detail: "Place exclusion group above included groups." },
      { title: "Re-evaluate policy via 'What If' tool" },
      { title: "Confirm with 3 affected users" },
    ],
  },
  {
    id: "RB-AMS-094", title: "Salesforce Flow — version conflict rollback",
    domain: "AMS", source: "AI-generated from INC0010053",
    rootCause: "Old version references remain active after API upgrade.",
    fixTime: "~15 min", validatedBy: "Amira Hassan", used: 4, successRate: 75,
    successDenominator: 4,
    validatedAt: "29 Apr 2026", lastUsed: "30 Apr 2026", lifecycle: "Under review",
    trigger: "Use when: 'FLOW_ELEMENT_ERROR — version mismatch' appears after a Flow API upgrade.",
    matchConfidence: 66,
    generatedFrom: ["INC0010053"],
    application: "Salesforce", tower: "AMS",
    steps: [
      { title: "Identify referencing flows with v55" },
      { title: "Roll references to v55 and re-publish" },
      { title: "Verify lead routing fires for 5 test submissions" },
    ],
  },
  {
    id: "RB-AMS-052", title: "Coupa SSO loop — Azure AD token alignment",
    domain: "AMS", source: "AI-generated from INC0010039",
    rootCause: "Token lifetime mismatch between Azure AD policy and Coupa session.",
    fixTime: "~12 min", validatedBy: "Amira Hassan", used: 11, successRate: 100,
    successDenominator: 11,
    validatedAt: "12 May 2026", lastUsed: "12 May 2026", lifecycle: "Validated",
    trigger: "Use when: users report login loops back to Coupa after SSO succeeds.",
    matchConfidence: 91,
    generatedFrom: ["INC0010039"],
    application: "Coupa", tower: "AMS",
    steps: [
      { title: "Align Coupa session timeout to Azure AD conditional access" },
      { title: "Clear pooled sessions" },
      { title: "Verify with 5 users" },
    ],
  },
  {
    id: "RB-IMS-013", title: "Legacy Citrix farm — boot loop after patch",
    domain: "IMS", source: "Imported from KB-CTX-2019-08",
    rootCause: "Citrix VDA registry key reset on monthly patch.",
    fixTime: "~30 min", validatedBy: "Marcus Brennan", used: 2, successRate: 50,
    successDenominator: 2,
    validatedAt: "12 Jan 2025", lastUsed: "04 Mar 2025", lifecycle: "Deprecated",
    trigger: "Use when: Citrix VDA fails to register with broker after Windows patch.",
    matchConfidence: 42,
    generatedFrom: [],
    application: "Citrix", tower: "EUC",
    steps: [
      { title: "Reset BrokerAgent registry key" },
      { title: "Restart Citrix Desktop Service" },
    ],
  },
];

// v2 enrichments applied to RUNBOOKS
const RUNBOOK_ENRICH: Record<string, Partial<Runbook>> = {
  "RB-AMS-201": {
    version: 3, blast: "Business unit",
    description: "Missing GL determination for a cost centre after OB40 table update. Reprocess via SM35, verify queue depth.",
    longDescription: {
      overview: [
        "Resolves SAP Concur GR/IR posting failures caused by a missing OB40 automatic account-determination entry.",
        "Restores the missing GL row for the affected chart of accounts and cost centre combination.",
        "Replays queued postings in SM35 background mode with errors-only display.",
        "Confirms the SAP posting queue drains cleanly and error rate returns to baseline.",
        "Exists because new cost centres are provisioned faster than the OB40 config is refreshed.",
      ],
      whenToUse: [
        "Ticket mentions 'GR/IR posting error', 'M7 312', or 'GL account not maintained' in SAP Concur.",
        "AP batch jobs fail at MIGO/MIRO after a recent OB40 configuration change.",
        "Concur error dashboard spikes above 20 failed postings per hour.",
        "Finance controller opens a P2 ticket around month-end close.",
        "Do NOT run when the failure is a locked cost centre, closed posting period, or broken RFC to ECC.",
      ],
      underTheHood: [
        "Logs into ECC via service account and opens OB40 in edit mode.",
        "Inserts the missing row (chart / transaction key / cost centre / GL) from the incident payload.",
        "Creates a transport request so the change is auditable in QA and PRD.",
        "Opens SM35 and reprocesses failed postings in background, errors-only, with per-step evidence.",
        "Halts, rolls back via the transport, and pages the SAP FICO on-call if any step fails.",
      ],
      impactAndBlastRadius: [
        "Scoped to a single business unit — OB40 rows are keyed by chart and cost centre.",
        "No user-visible downtime; Concur stays available and SM35 runs at low priority.",
        "GxP-adjacent: touches financial master data and writes full 21 CFR Part 11 audit evidence.",
        "Every step logs operator identity, timestamp, before/after values, and transport number.",
        "Requires Finance controller approval before auto-executing in production.",
      ],
      afterItRuns: [
        "Verifies M7 312 error rate is below 1% and SM35 queue depth is under 50.",
        "Attaches transport number, OB40 diff, and reprocessing log to the originating ticket.",
        "Files a follow-up to add the new cost centre to the monthly OB40 audit checklist.",
        "Links the postmortem to the SAP GL account determination KB.",
        "Auto-escalates to SAP FICO Tier 3 if the queue doesn't drain in 30 minutes.",
      ],
    },
    confFactors: [
      { label: "Pattern match to INC0010052", pct: 95 },
      { label: "Step outcome similarity (3/3)", pct: 100 },
      { label: "Root cause text similarity", pct: 82 },
      { label: "Historical success rate", pct: 100 },
    ],
    relatedKB: [
      { title: "SAP GL account determination guide", meta: "KB-SAP-GL-001 · Last updated 02 Apr 2026" },
      { title: "OB40 configuration best practices", meta: "KB-SAP-OB40-002 · Last updated 10 Jan 2026" },
      { title: "SM35 batch input troubleshooting", meta: "KB-SAP-SM35-003 · Last updated 18 Nov 2025" },
    ],
  },
  "RB-INFRA-042": {
    version: 2, blast: "Infrastructure",
    description: "logrotate misconfigured (weekly, no size cap). Reset by firmware updates on /var partition.",
    longDescription: {
      overview: [
        "Recovers an F5 BIG-IP appliance whose /var partition has filled past 85%.",
        "Root cause is logrotate misconfiguration (weekly, no size cap) reverted by firmware update.",
        "Clears the safe portion of stale LTM/APM logs older than seven days.",
        "Restores validated logrotate policy (daily / 500M / 14-day retention / compressed).",
        "Confirms disk usage stabilises comfortably below the alert threshold.",
      ],
      whenToUse: [
        "Zabbix or F5 UI reports /var above 85% on a BIG-IP appliance.",
        "Especially within 14 days of a firmware upgrade.",
        "Ticket titles like 'F5 disk full', 'BIG-IP logging stopped', 'LTM logs missing'.",
        "Correlated with TCP reset spike or Splunk drop in F5 log volume.",
        "Do NOT run during active failover, live config sync, or if pressure is on /shared.",
      ],
      underTheHood: [
        "SSHes into the appliance via read-write service account and snapshots df -h.",
        "Deletes LTM/APM logs older than 7 days from /var/log/ltm and archives.",
        "Skips /var/log/audit, /var/log/secure, and any files held open by processes.",
        "Rewrites /etc/logrotate.d/ltm with validated policy and reloads the service.",
        "Aborts and pages network on-call if disk stays above 80% or any delete fails.",
      ],
      impactAndBlastRadius: [
        "Limited to the single appliance being remediated — no failover or config sync.",
        "Data plane untouched; load-balanced applications see no user impact.",
        "Classified as 'Infrastructure' because F5s underpin all north-south traffic.",
        "Pre-flight confirms the appliance is not the active peer in a critical HA pair.",
        "All changes captured in local audit log and mirrored to the central SIEM.",
      ],
      afterItRuns: [
        "Waits 10 minutes and re-samples disk usage from Zabbix to confirm stability.",
        "Attaches before/after df output, new logrotate config, and deleted-file list to ticket.",
        "Files a change record to bake the config into the firmware-upgrade pre-check.",
        "Links to F5 log management KB and closes only after a full clean monitoring cycle.",
        "Auto-reopens and escalates to network engineering if usage climbs within 24 hours.",
      ],
    },
    confFactors: [
      { label: "Pattern match to INC0010061", pct: 97 },
      { label: "Step outcome similarity (3/3)", pct: 100 },
      { label: "Root cause text similarity", pct: 91 },
      { label: "Historical success rate (47/47)", pct: 100 },
    ],
    relatedKB: [
      { title: "F5 BIG-IP log management guide", meta: "KB-F5-LOG-001 · Last updated 05 Mar 2026" },
      { title: "Zabbix disk monitoring thresholds", meta: "KB-MON-002 · Last updated 12 Dec 2025" },
    ],
  },
  "RB-AMS-188": {
    version: 1, blast: "Business unit",
    description: "Ariba sync occasionally creates duplicate vendor records causing AP_INVOICES_INTERFACE failures.",
    longDescription: {
      overview: [
        "Cleans up duplicate vendor master records in Oracle EBS created by nightly Ariba sync.",
        "Duplicates cause AP_INVOICES_INTERFACE to fail vendor validation.",
        "Identifies the offending duplicate and deactivates it in AP_SUPPLIERS.",
        "Reprocesses stuck invoices so AP can continue posting without manual intervention.",
        "Uses reversible end-date deactivation — never deletes records.",
      ],
      whenToUse: [
        "AP_INVOICES_INTERFACE fails with a vendor validation error right after Ariba sync.",
        "AP clerk raises a ticket citing 'duplicate vendor rejected' or 'supplier not unique'.",
        "Two AP_SUPPLIERS rows share a tax registration number but different SUPPLIER_IDs.",
        "Spike of invoices sitting in the interface table with status REJECTED.",
        "Do NOT run when the duplicate is intentional or the failure is on a supplier payment account.",
      ],
      underTheHood: [
        "Connects to EBS via read-only reporting account to find candidate duplicates.",
        "Cross-references AP_SUPPLIERS and AP_SUPPLIER_SITES_ALL against the Ariba sync log.",
        "Switches to AP superuser and sets the duplicate's END_DATE_ACTIVE to today.",
        "Rebuilds the AP interface exception queue and reprocesses invoices in one batch.",
        "Halts and hands off to a Finance analyst if multiple candidates or posted invoices exist.",
      ],
      impactAndBlastRadius: [
        "Scoped to one business unit — vendor masters in EBS are organisation-scoped.",
        "No live invoicing is interrupted; only a stuck queue drains.",
        "Deactivation is fully reversible via a single field update.",
        "SOX-relevant: captured in EBS audit history and mirrored to the ITSM trail.",
        "Requires a Finance approver to co-sign auto-execution in production.",
      ],
      afterItRuns: [
        "Verifies the interface queue clears without new validation errors.",
        "Confirms reprocessed invoices reach APPROVED or PROCESSED status.",
        "Attaches deactivation timestamp, reprocessing outcome, and Ariba sync link to ticket.",
        "Files a follow-up with the Ariba integration team to harden dedupe logic.",
        "Escalates to Oracle EBS Tier 3 if the queue does not clear or invoices hit terminal REJECTED.",
      ],
    },
    confFactors: [
      { label: "Pattern match to INC0010058", pct: 85 },
      { label: "Step outcome similarity (2/3)", pct: 78 },
      { label: "Root cause text similarity", pct: 80 },
      { label: "Historical success rate (19/20)", pct: 95 },
    ],
    relatedKB: [
      { title: "Oracle EBS vendor deduplication", meta: "KB-EBS-VEND-001 · Last updated 01 Mar 2026" },
      { title: "Ariba sync troubleshooting guide", meta: "KB-ARIBA-003 · Last updated 09 Feb 2026" },
    ],
  },
  "RB-IMS-077": {
    version: 1, blast: "Department",
    description: "Group exclusion ordering causes precedence flip after CA policy edits. Contractor accounts blocked.",
    longDescription: {
      overview: [
        "Restores sign-in for contractors blocked by an Azure AD conditional access policy.",
        "Root cause is a policy edit that flipped precedence between included and excluded groups.",
        "Re-orders the group exclusions so contractors are correctly exempted.",
        "Re-evaluates the policy with the What If tool across canonical personas.",
        "Confirms sign-in success for a sample of affected real users.",
      ],
      whenToUse: [
        "Wave of contractor sign-in failures within hours of a CA policy edit.",
        "Failures share the same error code (typically AADSTS53003).",
        "Multiple P2 tickets from the same contractor department.",
        "Spike in Azure sign-in log tied to one specific policy name.",
        "Do NOT run when the block is a deliberate security tightening or affects full-time staff.",
      ],
      underTheHood: [
        "Connects to Microsoft Graph via the CA management service principal.",
        "Inspects includeGroups/excludeGroups order in the policy definition.",
        "Rewrites the policy in place to put the contractor exclusion at the top.",
        "Runs What If for US contractor, EU contractor, and full-time employee personas.",
        "Reverts to the captured previous policy JSON if any evaluation fails.",
      ],
      impactAndBlastRadius: [
        "Limited to a single department — policy only targets external contractors.",
        "Full-time employees and other CA policies are unaffected.",
        "All changes captured in Azure AD audit log with SP identity, version, and diff.",
        "Meets SOC2 and internal identity-governance evidence requirements.",
        "Runs human-in-the-loop for any edit outside the 'swap two entries' pattern.",
      ],
      afterItRuns: [
        "Waits 5 minutes for propagation and re-samples the sign-in log.",
        "Messages three real affected users via Teams to confirm sign-in works.",
        "Attaches before/after policy JSON, What If output, and log samples to the incident.",
        "Files a task with identity-engineering to add regression tests to policy CI.",
        "Escalates to identity on-call with one-click rollback if sign-in still fails after 15 min.",
      ],
    },
    confFactors: [
      { label: "Pattern match to INC0010031", pct: 91 },
      { label: "Step outcome similarity (3/3)", pct: 100 },
      { label: "Root cause text similarity", pct: 86 },
      { label: "Historical success rate (8/8)", pct: 100 },
    ],
    relatedKB: [
      { title: "Azure AD conditional access best practices", meta: "KB-AAD-CA-002 · Last updated 22 Apr 2026" },
    ],
  },
  "RB-AMS-094": {
    version: 1, blast: "Application",
    description: "Old v55 references remain active after Flow API upgrade. Roll back and re-publish.",
    reviewNote: "Reviewer: Amira Hassan · Concern: step 2 failure observed on API v57+ · Expected resolution: 20 May 2026.",
    longDescription: {
      overview: [
        "Resolves Salesforce 'FLOW_ELEMENT_ERROR — version mismatch' after a Flow API upgrade.",
        "Root cause is downstream Apex/process builders still referencing the old v55 signature.",
        "Identifies referencing artefacts, rolls the Flow reference back to v55, and re-publishes.",
        "Validates lead routing behaves correctly with synthetic submissions.",
        "Currently under review — step 2 fails on API v57+; fix expected 20 May 2026.",
      ],
      whenToUse: [
        "'FLOW_ELEMENT_ERROR' or 'flow is inactive' appears in debug logs after a Flow API upgrade.",
        "Sales ops report new leads are not being assigned to the correct queue.",
        "Marketing campaigns show zero flow executions in Salesforce reports.",
        "Salesforce health check flags inactive flow versions with active references.",
        "Do NOT run for genuinely broken flow logic or intentionally decommissioned flows.",
      ],
      underTheHood: [
        "Authenticates via metadata API using a scoped service account.",
        "Queries Tooling API for all Flow/FlowDefinition records and referencing Apex.",
        "Builds a manifest of every artefact still pinned to v55.",
        "Rolls FlowDefinition ActiveVersionNumber back to v55 and re-publishes.",
        "Halts, reverts, and prompts engineer confirmation on API v56+ due to known regression.",
      ],
      impactAndBlastRadius: [
        "Confined to a single Salesforce application — no other systems touched.",
        "Fully reversible by re-publishing whichever Flow version was active before.",
        "Advisory mode by default — prepares the change and shows a diff for human sign-off.",
        "Revenue-critical processes (lead routing) require an operator to approve deploy.",
        "All actions captured in Salesforce audit trail with deployment ID and version diffs.",
      ],
      afterItRuns: [
        "Submits 5 synthetic web-to-lead records to validate queue assignment within 30s.",
        "Attaches deployment result, flow XML diff, and validation output to the ticket.",
        "Files a follow-up with Salesforce dev to update references to the current Flow API.",
        "Links to the Salesforce Flow versioning KB.",
        "Escalates to Salesforce Tier 3 and pauses the Flow if any synthetic lead fails.",
      ],
    },
    confFactors: [
      { label: "Pattern match to INC0010053", pct: 70 },
      { label: "Step outcome similarity (2/3)", pct: 67 },
      { label: "Root cause text similarity", pct: 62 },
      { label: "Historical success rate (3/4)", pct: 75 },
    ],
    relatedKB: [
      { title: "Salesforce Flow versioning guide", meta: "KB-SF-FLOW-002 · Last updated 20 Apr 2026" },
    ],
  },
  "RB-AMS-052": {
    version: 2, blast: "Business unit",
    description: "Token lifetime mismatch between Azure AD policy and Coupa session config causes SSO loops.",
    longDescription: {
      overview: [
        "Fixes the Coupa SSO 'sign-in loop' caused by Azure AD token lifetime shorter than Coupa session.",
        "Client authenticates, token expires mid-session, user bounces back to sign-in repeatedly.",
        "Realigns the two timeouts so tokens outlive Coupa sessions with a safe margin.",
        "Clears pooled sessions that still hold stale token state.",
        "Confirms a clean sign-in for a sample of canary users.",
      ],
      whenToUse: [
        "Multiple users report being sent back to Coupa sign-in shortly after a successful SSO.",
        "Tickets say 'keeps logging me out', 'SSO loop', or 'cannot stay signed in to Coupa'.",
        "Azure sign-in log shows rapid successive successful sign-ins for the Coupa app.",
        "Azure AD token lifetime is shorter than Coupa's session timeout (or either was recently edited).",
        "Do NOT run for broken federation certs, mis-scoped CA policies, or browser cookie issues.",
      ],
      underTheHood: [
        "Reads the Azure AD token lifetime policy applied to the Coupa enterprise app via Graph.",
        "Reads Coupa's session configuration through the Coupa admin API.",
        "Extends the Azure AD token lifetime to at least 15 minutes above the Coupa timeout.",
        "Invalidates all pooled Coupa sessions so no user holds a stale token.",
        "Halts and pages identity on-call if either configuration cannot be read or written.",
      ],
      impactAndBlastRadius: [
        "Scoped to one business unit — change targets the Coupa enterprise app only.",
        "No other applications sharing the tenant are affected.",
        "Pooled-session clear forces active Coupa users to sign in again; scheduled outside hours.",
        "All changes captured in Azure AD audit log and mirrored to ITSM evidence.",
        "Security-sensitive: requires identity approver to co-sign auto-execution in production.",
      ],
      afterItRuns: [
        "Waits 5 minutes for propagation and re-reads both configurations.",
        "Asks 5 canary users to sign in and confirms 10-minute session stability.",
        "Attaches before/after config, invalidation output, and canary outcomes to the ticket.",
        "Files a follow-up to add a scheduled drift check between the two timeouts.",
        "Rolls back and escalates if any canary user still hits the loop.",
      ],
    },
    confFactors: [
      { label: "Pattern match to INC0010039", pct: 94 },
      { label: "Step outcome similarity (3/3)", pct: 100 },
      { label: "Root cause text similarity", pct: 88 },
      { label: "Historical success rate (11/11)", pct: 100 },
    ],
    relatedKB: [
      { title: "Coupa SSO configuration guide", meta: "KB-COUPA-SSO-001 · Last updated 03 May 2026" },
      { title: "Azure AD token lifetime policy", meta: "KB-AAD-TOKEN-003 · Last updated 14 Apr 2026" },
    ],
  },
  "RB-IMS-013": {
    version: 1, blast: "Department",
    description: "Citrix VDA registry key reset on monthly patch. Legacy runbook — replacement recommended.",
    longDescription: {
      overview: [
        "Legacy runbook for the older Citrix XenDesktop 7.15 farm.",
        "Addresses monthly Windows patch resetting the BrokerAgent registry key on the VDA.",
        "Prevents boot-loop by resetting the key and restarting the Citrix Desktop Service.",
        "Retained only for the two remaining legacy farms.",
        "A modern replacement runbook is being drafted by EUC engineering.",
      ],
      whenToUse: [
        "VDA fails to register with the broker within 15 minutes of a Windows patch reboot.",
        "Citrix Director dashboard flags the machine as 'unregistered'.",
        "Users report 'black screen on Citrix' or 'cannot connect to my virtual desktop'.",
        "Do NOT run against Citrix Cloud, Citrix DaaS, or VDA 2203+ (registry path has moved).",
        "Blocked from auto-execution — historical success rate is only 50%.",
      ],
      underTheHood: [
        "Opens a remote PowerShell session via the domain admin service account.",
        "Backs up the current BrokerAgent registry value before any change.",
        "Resets the key to the vendor-recommended default.",
        "Restarts the 'Citrix Desktop Service' and waits up to 2 minutes for Running state.",
        "Halts and pages EUC on-call if the key can't be read, service fails, or VDA stays unregistered.",
      ],
      impactAndBlastRadius: [
        "Contained to one department — each legacy farm serves a specific business function.",
        "Fully reversible from the captured registry backup.",
        "Platform is out of vendor support, so every run is treated as high-risk.",
        "Requires an EUC engineer to observe in real time.",
        "Writes to Windows event log and Citrix broker audit trail; evidence stored with ticket.",
      ],
      afterItRuns: [
        "Checks Citrix Director dashboard for a 'registered' state.",
        "Has a canary user launch a session and confirm login screen within 1 minute.",
        "Attaches registry backup, service log, and broker status to the ticket.",
        "Creates a follow-up pointing to the modern replacement runbook (draft).",
        "Rolls back the registry key and escalates if registration fails.",
      ],
    },
    confFactors: [
      { label: "Pattern match", pct: 45 },
      { label: "Step outcome similarity", pct: 50 },
      { label: "Root cause text similarity", pct: 40 },
      { label: "Historical success rate (1/2)", pct: 50 },
    ],
    relatedKB: [
      { title: "Citrix VDA registry reference", meta: "KB-CTX-2019-08 · Archived" },
    ],
  },

};
RUNBOOKS.forEach((r) => Object.assign(r, RUNBOOK_ENRICH[r.id] ?? {}));

export const REPORT = {
  period: "May 2026",
  certifiedBy: { prepared: "Amira Hassan", reviewed: "Priya Shah", approved: "Lara Westwood (Service Owner)", date: "31 May 2026" },
  kpis: [
    { label: "SLA compliance", value: "91%", delta: "↑ from 84% last month", tone: "good" as const },
    { label: "Avg MTTR", value: "2.8h", delta: "↓ 38% vs without AI assist", tone: "good" as const },
    { label: "AI assist adoption", value: "74%", delta: "↑ from 52% last month", tone: "good" as const },
    { label: "Tickets resolved", value: "145", delta: "AMS: 84 · IMS: 61", tone: "neutral" as const },
    { label: "Repeat incidents", value: "4", delta: "↓ from 11 last month", tone: "good" as const },
    { label: "Est. hours saved", value: "186h", delta: "by AI assistance", tone: "good" as const },
  ],
  topApps: [
    { name: "SAP Concur", tickets: 34, sla: 88, pct: 100, mttr: "3.1h" },
    { name: "SAP ECC", tickets: 26, sla: 92, pct: 75, mttr: "2.5h" },
    { name: "Oracle EBS", tickets: 21, sla: 79, pct: 60, mttr: "3.8h" },
    { name: "MuleSoft", tickets: 15, sla: 94, pct: 44, mttr: "1.9h" },
    { name: "Ariba", tickets: 12, sla: 91, pct: 35, mttr: "2.2h" },
  ],
  repeatBreakdown: [
    { app: "SAP Concur", count: 2 },
    { app: "MuleSoft", count: 1 },
    { app: "Azure AD", count: 1 },
  ],
  changeRiskSummary: { flagged: 7, preValidated: 5, deferred: 2, incidentsFromFlagged: 0 },
  aiImpact: [
    ["Tickets where AI identified root cause", "108 / 145 (74%)"],
    ["AI fix suggestion adopted by engineer", "73 / 108 (68%)"],
    ["Proactive change risks flagged", "7 changes"],
    ["Incidents prevented by early risk flag", "2 confirmed"],
    ["MTTR with AI vs without", "2.8h vs 4.5h (38% faster)"],
  ] as [string, string][],
  hoursSavedFormula: "Based on average 1.3h/ticket manual resolution time vs 0.05h AI-assisted resolution time × 145 tickets.",
  resilience: [
    { sev: "high" as const, title: "2 high-severity findings fixed", detail: "Pre-deploy validation + SLG1 logging added to SAP ABAP pipeline" },
    { sev: "med" as const, title: "4 medium-severity improvements raised", detail: "RFC retry logic, Zabbix thresholds, Ansible drift detection" },
    { sev: "low" as const, title: "Repeat incidents reduced by 64%", detail: "From 11 to 4 via code resilience improvements" },
  ],
  trend3Month: [
    { month: "Mar", sla: 84, mttr: 4.5, adoption: 41 },
    { month: "Apr", sla: 88, mttr: 3.6, adoption: 58 },
    { month: "May", sla: 91, mttr: 2.8, adoption: 74 },
  ],
  aiNarrative: [
    "May was the strongest service-delivery month in the AMS & IMS programme to date. SLA compliance climbed 7 points to 91%, driven primarily by a 40% reduction in SAP Concur incidents and faster L2 triage on Oracle EBS.",
    "AI assistance reached 74% adoption — up from 52% in April. The 145 resolved tickets benefited from an estimated 186 hours of engineer time saved through AI-generated root-cause hypotheses and runbook-matched remediation.",
    "Looking forward, two themes warrant attention: (1) Oracle EBS SLA is still below target at 79% — a focused resilience sprint is recommended; (2) repeat incidents on SAP Concur remained at 2, suggesting the GL determination fix needs to be codified as a preventive control.",
  ],
};

// ============================================================================
// Service Desk + EUC tickets (merged into the single Incidents table)
// ============================================================================

const SDK_EUC_TICKETS: Ticket[] = [
  {
    id: "SDK0007732", title: "Cannot connect to VPN — Madrid office",
    domain: "AMS", severity: "P3", sla: "3h 20m", slaState: "ok",
    owner: "Lina Park", ownerInitials: "LP", ownerRole: "L1 Service desk",
    aiFinding: "VPN client config drift — KB-0388 matches", confidence: 0.78,
    app: "Cisco AnyConnect", appSub: "VPN", status: "Assigned", completion: 25,
    raisedAt: "13 May 2026, 09:14", timeSince: "1h 12m",
    lastUpdatedTime: "09:14:00", lastUpdatedDate: "2026-05-13",
    affectedUsers: "Felipe Santos · Madrid",
    ticketType: "Service Desk", ticketSource: "ITSM", agentAutonomy: "T2",
    slaMinutesRemaining: 200, categoryKind: "Service Request",
    detail: {
      summary: "User unable to establish VPN tunnel after Windows 11 22H2 to 23H2 upgrade.",
      rootCause: "AnyConnect 4.x DNE driver removed during in-place upgrade.",
      suggestedFix: "Reinstall AnyConnect 4.10.07 with DNE rebuild. Verify tunnel.",
      symptoms: ["VPN client errors out with 'Cannot initialize connection'", "Tunnel adapter missing in ipconfig"],
      timeline: [
        { ts: "13 May 2026, 09:14", text: "Ticket raised via Teams bot", author: "Felipe Santos", team: "Madrid office", level: "L1", kind: "System" },
        { ts: "13 May 2026, 09:18", text: "AI matched KB-0388 — 92% confidence", author: "Reinvention.AI", team: "AI Assist", level: "L1", kind: "Work notes" },
      ],
    },
  },
  {
    id: "SDK0007733", title: "MFA reset for new phone",
    domain: "AMS", severity: "P4", sla: "1d 0h", slaState: "ok",
    owner: "Lina Park", ownerInitials: "LP", ownerRole: "L1 Service desk",
    aiFinding: "Self-service eligible — auto-resolved", confidence: 0.96,
    app: "Azure AD", appSub: "Identity", status: "Resolved", completion: 100,
    raisedAt: "13 May 2026, 10:02", timeSince: "24m",
    lastUpdatedTime: "10:08:00", lastUpdatedDate: "2026-05-13",
    affectedUsers: "Yuki Tanaka · Tokyo",
    ticketType: "Service Desk", ticketSource: "ITSM", agentAutonomy: "T4",
    slaMinutesRemaining: 1400, categoryKind: "Service Request",
    timeToResolve: "6m", resolutionMethod: "AI-assisted",
    detail: {
      summary: "MFA method needs reset after phone replacement.",
      rootCause: "Standard user-lifecycle request.",
      suggestedFix: "Deflect to self-service portal · push verification reset link.",
      symptoms: ["User cannot complete MFA challenge"],
      timeline: [
        { ts: "13 May 2026, 10:02", text: "Ticket raised via portal", author: "Yuki Tanaka", team: "Tokyo office", kind: "System" },
        { ts: "13 May 2026, 10:08", text: "AI auto-resolved · reset link delivered · user confirmed", author: "Reinvention.AI", team: "AI Assist", kind: "Work notes" },
      ],
    },
  },
  {
    id: "SDK0007735", title: "Request new monitor — accessibility accommodation",
    domain: "AMS", severity: "P4", sla: "2d 0h", slaState: "ok",
    owner: "Marcus Brennan", ownerInitials: "MB", ownerRole: "L1 Service desk",
    aiFinding: "Service request · catalog item CAT-0118", confidence: 0.88,
    app: "Service Catalog", appSub: "Hardware", status: "In progress", completion: 40,
    raisedAt: "13 May 2026, 08:42", timeSince: "1h 44m",
    lastUpdatedTime: "08:42:00", lastUpdatedDate: "2026-05-13",
    affectedUsers: "Rohit Verma · Bangalore",
    ticketType: "Service Desk", ticketSource: "ITSM", agentAutonomy: "T2",
    slaMinutesRemaining: 2800, categoryKind: "Service Request",
    detail: {
      summary: "Accessibility accommodation request — 27\" 4K monitor approved by manager.",
      rootCause: "—",
      suggestedFix: "Route to Procurement · ship from Bangalore depot.",
      symptoms: ["User on small laptop screen — eye strain reported"],
      timeline: [
        { ts: "13 May 2026, 08:42", text: "Request raised", author: "Rohit Verma", kind: "System" },
        { ts: "13 May 2026, 09:10", text: "Manager approval received", author: "Karthik Iyer", team: "Engineering", kind: "Field changes" },
      ],
    },
  },
  {
    id: "EUC0001214", title: "Laptop will not boot — black screen after BIOS",
    domain: "IMS", severity: "P2", sla: "4h 30m", slaState: "warn",
    owner: "Tomasz Kowal", ownerInitials: "TK", ownerRole: "L2 EUC engineer",
    aiFinding: "Disk SMART failure suspected — replace SSD", confidence: 0.82,
    app: "Dell Latitude 7440", appSub: "Endpoint", status: "Assigned", completion: 30,
    raisedAt: "13 May 2026, 07:55", timeSince: "2h 38m",
    lastUpdatedTime: "07:55:00", lastUpdatedDate: "2026-05-13",
    affectedUsers: "Hanna Kowalski · Warsaw",
    ticketType: "EUC", ticketSource: "ITSM", agentAutonomy: "T1",
    slaMinutesRemaining: 270, categoryKind: "EUC",
    device: {
      hostname: "WAR-WS-0233", model: "Dell Latitude 7440", assetTag: "TKD-WAR-09812",
      location: "Warsaw HQ · Floor 4 · Desk W-118", endUser: "Hanna Kowalski", os: "Win 11 22H2",
    },
    fieldVisits: [],
    detail: {
      summary: "Boots into BIOS post then black screen. SMART pre-fail counters elevated in Intune telemetry.",
      rootCause: "Likely NVMe SSD failure — pending on-site diagnostic.",
      suggestedFix: "On-site swap of NVMe SSD, restore from OneDrive backup, run validation.",
      symptoms: ["Black screen after vendor logo", "Intune flagged disk_predicted_failure=true on last sync"],
      timeline: [
        { ts: "13 May 2026, 07:55", text: "User called service desk", author: "Marcus Brennan", team: "Service Desk", level: "L1", kind: "System" },
        { ts: "13 May 2026, 08:14", text: "Field visit scheduled · Warsaw HQ 14:00", author: "Tomasz Kowal", team: "EUC", level: "L2", kind: "Work notes" },
      ],
    },
  },
  {
    id: "EUC0001215", title: "Conference room A/V — projector flicker (Madrid Boardroom)",
    domain: "IMS", severity: "P3", sla: "1d 4h", slaState: "ok",
    owner: "Lina Park", ownerInitials: "LP", ownerRole: "L1 EUC engineer",
    aiFinding: "HDMI cable degradation likely · check vendor swap kit", confidence: 0.61,
    app: "Crestron AV", appSub: "Meeting Room", status: "New", completion: 10,
    raisedAt: "13 May 2026, 09:30", timeSince: "1h 04m",
    lastUpdatedTime: "09:30:00", lastUpdatedDate: "2026-05-13",
    affectedUsers: "Exec meeting · Madrid HQ",
    ticketType: "EUC", ticketSource: "ITSM", agentAutonomy: "T1",
    slaMinutesRemaining: 1680, categoryKind: "EUC",
    device: {
      hostname: "MAD-AV-BR01", model: "Crestron NVX-360 + Epson 5050", assetTag: "TKD-MAD-AV-0021",
      location: "Madrid HQ · 12F · Boardroom A", endUser: "Reception / Exec admin", os: "Crestron OS 3.2",
    },
    fieldVisits: [],
    detail: {
      summary: "Projector flickers ~every 3 minutes during exec meetings — recurrent over last 2 weeks.",
      rootCause: "Pending diagnosis — telemetry shows EDID renegotiation events.",
      suggestedFix: "Replace HDMI cable, verify NVX-360 firmware ≥ 4.1.2.",
      symptoms: ["Flicker every ~3 min", "EDID renegotiation logged in Crestron portal"],
      timeline: [
        { ts: "13 May 2026, 09:30", text: "Ticket raised by exec admin", author: "Reception", team: "Madrid HQ", kind: "System" },
      ],
    },
  },
  {
    id: "EUC0001218", title: "Printer fleet replacement — Tokyo office",
    domain: "IMS", severity: "P4", sla: "5d 0h", slaState: "ok",
    owner: "Unassigned", ownerInitials: "—", ownerRole: "EUC backlog",
    aiFinding: "Bulk field visit · 8 units · vendor coordination required", confidence: 0.74,
    app: "HP MFP fleet", appSub: "Print", status: "New", completion: 5,
    raisedAt: "12 May 2026, 16:10", timeSince: "18h 24m",
    lastUpdatedTime: "16:10:00", lastUpdatedDate: "2026-05-12",
    affectedUsers: "Tokyo office · all floors",
    ticketType: "EUC", ticketSource: "Reinvention.AI", agentAutonomy: "T1",
    slaMinutesRemaining: 7000, categoryKind: "EUC",
    device: {
      hostname: "TOK-PRT-FLEET", model: "HP LaserJet M608 (8 units)", assetTag: "TKD-TOK-PRT-*",
      location: "Tokyo office · floors 3-5", endUser: "All-staff", os: "HP firmware 2024.4",
    },
    fieldVisits: [],
    detail: {
      summary: "End-of-life fleet replacement — 8 MFP units across 3 floors.",
      rootCause: "Scheduled hardware refresh.",
      suggestedFix: "Vendor delivery Fri · field visit Sat to swap + decommission old units.",
      symptoms: ["Units past EOL", "Spare parts unavailable from vendor"],
      timeline: [
        { ts: "12 May 2026, 16:10", text: "Refresh request raised by facilities", author: "Aiko Sato", team: "Tokyo Facilities", kind: "System" },
      ],
    },
  },
];

TICKETS.push(...SDK_EUC_TICKETS);

// Derive categoryKind for legacy entries that didn't set it.
TICKETS.forEach((t) => {
  if (t.categoryKind) return;
  if (t.ticketType === "EUC") t.categoryKind = "EUC";
  else if (t.ticketType === "Service Desk") t.categoryKind = "Service Request";
  else t.categoryKind = "Incident";
});

// ============================================================================
// Proactive AI Alerts (signals · no ticket yet)
// ============================================================================

export type ProactiveSignalType = "Anomaly" | "Trend" | "Prediction" | "Correlation";
export type ProactiveStatus = "Open" | "Acknowledged" | "Converted" | "Dismissed";

export interface ProactiveAlert {
  id: string;
  signalType: ProactiveSignalType;
  status: ProactiveStatus;
  application: string;
  summary: string;
  detected: string;
  confidence: number;          // 0-1
  predictedImpact: string;
  similarPast?: string;
  suggestedRunbook?: string;
  owner: string;
  evidence: { label: string; spark: number[] }[];
  rationale: string;
  historical: { id: string; date: string; note: string }[];
}

export const PROACTIVE_ALERTS: ProactiveAlert[] = [
  {
    id: "PRA-0241", signalType: "Prediction", status: "Open", application: "ServiceNow MID",
    summary: "MID server queue saturation predicted in ~2h (prod-emea-02).",
    detected: "12 min ago", confidence: 0.86, predictedImpact: "ITSM intake stalls · ~600 tickets backlog",
    similarPast: "INC0009244", suggestedRunbook: "Bounce MID worker · EU-prod", owner: "AIOps",
    evidence: [
      { label: "Queue depth (10m)", spark: [12, 14, 18, 22, 28, 34, 42, 49, 58, 70] },
      { label: "Worker CPU %",      spark: [42, 45, 51, 58, 63, 71, 78, 82, 87, 91] },
    ],
    rationale: "Queue depth and worker CPU both crossing 2-sigma envelope. Pattern matches the 4-week ago saturation that became INC0009244 within 1h 40m.",
    historical: [
      { id: "INC0009244", date: "12 Apr 2026", note: "Same MID node · resolved with worker bounce (18m)" },
      { id: "INC0008902", date: "06 Mar 2026", note: "Different node · queue cleared via scale-out" },
    ],
  },
  {
    id: "PRA-0242", signalType: "Trend", status: "Open", application: "SAP ECC",
    summary: "IDOC backlog growth rate suggests breach before next batch.",
    detected: "27 min ago", confidence: 0.74, predictedImpact: "PO confirmations late for EMEA suppliers",
    similarPast: "INC0009718", suggestedRunbook: "Drain IDOC queue · ECC-EU", owner: "AIOps",
    evidence: [
      { label: "IDOC backlog",   spark: [100, 110, 122, 138, 160, 184, 210, 240, 275, 312] },
      { label: "RFC throughput", spark: [88, 86, 84, 82, 80, 78, 75, 72, 70, 68] },
    ],
    rationale: "Backlog growing at +12% / 5min while RFC throughput trending down. Historical breach occurs at ~450 IDOCs.",
    historical: [{ id: "INC0009718", date: "30 Apr 2026", note: "Same pattern · drain runbook resolved in 22m" }],
  },
  {
    id: "PRA-0243", signalType: "Anomaly", status: "Acknowledged", application: "Azure AD",
    summary: "Token issuance latency P95 +38% over baseline — no incident yet.",
    detected: "44 min ago", confidence: 0.69, predictedImpact: "Possible SSO slowdown across O365 & Coupa",
    similarPast: undefined, suggestedRunbook: "Check AAD regional health", owner: "Priya Nair",
    evidence: [
      { label: "Token P95 (ms)", spark: [180, 188, 195, 210, 232, 248, 260, 272, 281, 288] },
      { label: "Error rate %",   spark: [0.1, 0.1, 0.2, 0.2, 0.3, 0.3, 0.4, 0.4, 0.5, 0.5] },
    ],
    rationale: "Latency anomaly localized to EU-West. Microsoft status page clear — likely tenant-side conditional access evaluation cost.",
    historical: [],
  },
  {
    id: "PRA-0244", signalType: "Correlation", status: "Open", application: "Oracle EBS",
    summary: "Concurrent program failure rate climbing — review batch schedule overlap.",
    detected: "1h 12m ago", confidence: 0.62, predictedImpact: "AP / GL close jobs may miss SLA",
    similarPast: "INC0009811", suggestedRunbook: "Re-stagger CM job windows", owner: "Rajan Mehta",
    evidence: [
      { label: "CM failures",   spark: [2, 3, 3, 4, 5, 6, 6, 7, 8, 9] },
      { label: "Run queue len", spark: [12, 12, 14, 16, 18, 19, 22, 24, 26, 29] },
    ],
    rationale: "Failures correlate with overlap between AP_INTERFACE and GL_TRANSFER windows since CHG0044087.",
    historical: [{ id: "INC0009811", date: "28 Apr 2026", note: "Same overlap · resolved by re-stagger" }],
  },
  {
    id: "PRA-0245", signalType: "Prediction", status: "Open", application: "F5 Load Bal.",
    summary: "/var partition growth suggests breach in ~6h on bigip-eu-02.",
    detected: "1h 40m ago", confidence: 0.88, predictedImpact: "Mgmt plane disruption risk",
    similarPast: "INC0010061", suggestedRunbook: "Clear stale logs · fix logrotate", owner: "AIOps",
    evidence: [
      { label: "/var %", spark: [62, 64, 67, 70, 73, 76, 79, 82, 84, 87] },
    ],
    rationale: "Same logrotate misconfig signature as INC0010061. Predict /var=98% in ~6h at current rate.",
    historical: [{ id: "INC0010061", date: "13 May 2026", note: "Logrotate fix resolved in 20m" }],
  },
  {
    id: "PRA-0246", signalType: "Anomaly", status: "Dismissed", application: "Workday",
    summary: "HCM → SAP sync queue spike — drained automatically.",
    detected: "3h 02m ago", confidence: 0.55, predictedImpact: "None — drained",
    similarPast: undefined, suggestedRunbook: "—", owner: "AIOps",
    evidence: [{ label: "Queue depth", spark: [40, 60, 90, 120, 180, 200, 160, 110, 70, 30] }],
    rationale: "Transient spike during maintenance window — system self-recovered.",
    historical: [],
  },
];


