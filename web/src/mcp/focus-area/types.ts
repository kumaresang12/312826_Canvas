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

export type UploadError = 'invalid-type' | 'size-exceeded' | null;

export interface UploadState {
  file: File | null;
  xmlContent: string | null;
  error: UploadError;
  showPreview: boolean;
}
