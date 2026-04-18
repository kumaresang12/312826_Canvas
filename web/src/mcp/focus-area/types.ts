// ─── Focus Area domain types ───────────────────────────────────────────────

export interface Variant {
  asIsDigitalTwinVarientUId: string;
  varientName: string;
  usagePercent: number;
  displayOrder: number | null;
  fileName: string | null;
  isPrimary: boolean;
  isBaseVariant: boolean;
  isReinventEnabled: boolean;
  reinventionStatus: string;
}

export interface Capability {
  name: string;
  id: string;
  displayOrder: number;
  isDeleted: boolean;
  asIs: unknown;
  toBe: unknown;
  unit: unknown;
  metricType: unknown;
  benchMark: unknown;
  equation: unknown;
  status: string;
  remarks: unknown;
  valuePotential: unknown;
  isRelationshipCompleted: boolean;
  isMachineDiagnosticCompleted: boolean;
  isGoldenAvailable: boolean;
  isProcessMapAvailable: boolean;
  variants: Variant[];
  isParkedStatus: boolean;
  vdvlMetricuniqueid: unknown;
}

export interface FocusArea {
  name: string;
  id: string;
  displayOrder: number;
  displayName: string;
  isActive: boolean;
  isAdded: boolean;
  isDeleted: boolean;
  isEdited: boolean;
  description: string;
  capabilityList: Capability[];
  valueLeverMetrics: unknown;
  valueDriverMetrics: unknown;
}

export interface FocusAreaListResponse {
  focusAreaList: FocusArea[];
  faults: unknown[];
  cachekey: string;
}

// ─── Upload state ──────────────────────────────────────────────────────────

export type UploadError = "invalid-type" | "size-exceeded" | null;

export interface UploadState {
  file: File | null;
  xmlContent: string | null;
  error: UploadError;
  showPreview: boolean;
}

// ─── MCP Payload Types ──────────────────────────────────────────────────────

/** Capability in the MCP payload format */
export interface McpPayloadCapability {
  name: string;
  id: string;
}

/** Process/Focus Area in the MCP payload format - handles field name variations */
export interface McpPayloadProcess {
  processName?: string; // Alternative: "name"
  name?: string;
  processId?: string; // Alternative: "id"
  id?: string;
  capablityList?: McpPayloadCapability[] | string; // Can be array or ID string
  list?: McpPayloadCapability[]; // Alternative field for capabilities array
}

/** MCP Response payload for focus-area UI */
export interface McpFocusAreaResponse {
  responseType: "ui";
  uiKind: "focus-area";
  title: string;
  data: McpPayloadProcess[];
}

/** Helper to normalize MCP payload to internal Capability type */
export function normalizeCapability(cap: McpPayloadCapability): Capability {
  return {
    name: cap.name,
    id: cap.id,
    displayOrder: 0,
    isDeleted: false,
    asIs: null,
    toBe: null,
    unit: null,
    metricType: null,
    benchMark: null,
    equation: null,
    status: "NotStarted",
    remarks: null,
    valuePotential: null,
    isRelationshipCompleted: false,
    isMachineDiagnosticCompleted: false,
    isGoldenAvailable: false,
    isProcessMapAvailable: false,
    variants: [],
    isParkedStatus: false,
    vdvlMetricuniqueid: null,
  };
}

/** Helper to normalize MCP payload to internal FocusArea type */
export function normalizeFocusArea(process: McpPayloadProcess): FocusArea {
  const name = process.processName || process.name || "Unnamed";
  const id = process.processId || process.id || "";

  // Extract capabilities from either capablityList or list field
  const capsArray = Array.isArray(process.capablityList)
    ? process.capablityList
    : Array.isArray(process.list)
      ? process.list
      : [];

  return {
    name,
    id,
    displayOrder: 0,
    displayName: name,
    isActive: true,
    isAdded: false,
    isDeleted: false,
    isEdited: false,
    description: "",
    capabilityList: capsArray.map(normalizeCapability),
    valueLeverMetrics: null,
    valueDriverMetrics: null,
  };
}
