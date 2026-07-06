import React from "react";
import { LuTag, LuDollarSign, LuShieldCheck, LuWrench, LuActivity } from "react-icons/lu";
import type { AgentCreationState } from "../create/types";

// ── Step definitions ──────────────────────────────────────────────────────────

export type PublishStep = "listing" | "roi" | "catalog" | "technical" | "deployment";

export const STEPS: { key: PublishStep; label: string; icon: React.ReactNode }[] = [
  { key: "listing",    label: "Listing & overview",         icon: <LuTag size={14} /> },
  { key: "roi",        label: "Business value & ROI",       icon: <LuDollarSign size={14} /> },
  { key: "catalog",    label: "Catalog & compliance",       icon: <LuShieldCheck size={14} /> },
  { key: "technical",  label: "Technical build",            icon: <LuWrench size={14} /> },
  { key: "deployment", label: "Deployment & observability", icon: <LuActivity size={14} /> },
];

// ── State interfaces ──────────────────────────────────────────────────────────

export interface ListingState {
  assetType: string;
  contributionType: string;
  listingName: string;
  description: string;
  version: string;
  publisher: string;
  license: string;
  lastUpdated: string;
  department: string;
  domainInput: string;
  domainTags: string[];
  capabilitiesInput: string;
  capabilitiesTags: string[];
  integrationsInput: string;
  integrationsTags: string[];
  categories: { name: string; valuesInput: string; values: string[] }[];
  useCases: { title: string; description: string }[];
  tagsKeywords: string;
  ownerContact: string;
  supportChannel: string;
  shortTagline: string;
  tags: string;
  visibility: "private" | "organization" | "marketplace";
  iconUrl: string;
  screenshotUrls: string;
}

export interface RoiState {
  expectedOutcome: string;
  problemSolved: string;
  currentMonthlyCost: string;
  currentMonthlyHours: string;
  pricingModel: string;
  basePrice: string;
  pricePerRun: string;
  timeSavedPerRun: string;
  estimatedRunsPerMonth: string;
  tierLabel: string;
  tierBenefitsInput: string;
  tierBenefits: string[];
  costCompute: string;
  costApiCalls: string;
  costStorage: string;
  costSupport: string;
  roiSummary: string;
  monthlyCostSaved: string;
  hoursSavedPerMonth: string;
  calculatedRoi: string;
  errorReduction: string;
  paybackPeriod: string;
  adoptionRate: string;
  satisfaction: string;
  usageRating: string;
  totalRuns: string;
  performanceStats: { name: string; value: string }[];
}

export interface CatalogState {
  wikiOverview: string;
  userGuide: string;
  apiDocumentation: string;
  slaDefinitions: string;
  costModel: string;
  roiMetricsFile: string;
  usageMetricsFile: string;
  audience: string;
  complianceCheckInput: string;
  complianceChecks: string[];
  coverImage: string;
  demoVideo: string;
  architecturalDiagram: string;
  galleryImagesInput: string;
  galleryImages: string[];
  category: string;
  subcategory: string;
  complianceStandards: string;
  dataHandling: string;
  piiHandling: string;
  licenseType: string;
  documentation: string;
}

export interface TechnicalState {
  repositoryUrl: string;
  branch: string;
  commit: string;
  artifactPath: string;
  dependentAgentsInput: string;
  dependentAgents: string[];
  dependentToolsInput: string;
  dependentTools: string[];
  pythonPackagesInput: string;
  pythonPackages: string[];
  runtimeName: string;
  language: string;
  pythonVersion: string;
  mainModule: string;
  port: string;
  imageReference: string;
  cpu: string;
  memory: string;
  invokeTimeout: string;
  maxInFlight: string;
  supportedPlatformsInput: string;
  supportedPlatforms: string[];
  selectedPlatform: string;
  httpMethods: string[];
  contentType: string;
  chatTestEndpoint: string;
  chatMethod: string;
  chatRequestBody: string;
  requiredParams: { name: string; type: string; description: string }[];
  optionalParams: { name: string; type: string; description: string }[];
  outputSchema: string;
  entrypointType: string;
  entrypointRoute: string;
  healthRoute: string;
  configParams: string[];
  requiredSecrets: string[];
}

export interface DeploymentState {
  baseUrl: string;
  protocol: string;
  port: string;
  connectTimeout: string;
  readTimeout: string;
  retryMaxAttempts: string;
  backoffMultiplier: string;
  initialDelay: string;
  invocationType: string;
  invocationRoute: string;
  ratePerMinute: string;
  ratePerHour: string;
  ratePerDay: string;
  burstLimit: string;
  throttleWhenExceeded: boolean;
  retryableCodesInput: string;
  retryableCodes: string[];
  nonRetryableCodesInput: string;
  nonRetryableCodes: string[];
  errorMessages: { [code: string]: string };
  readinessPath: string;
  readinessMethod: string;
  readinessInitialDelay: string;
  readinessTimeout: string;
  readinessExpectedCode: string;
  livenessPath: string;
  livenessMethod: string;
  livenessPeriod: string;
  livenessTimeout: string;
  failureThreshold: string;
  exposeHostedUi: boolean;
  envProvider: string;
  envEndpoint: string;
  envApiKeyRef: string;
  envApiVersion: string;
  envModelDeployment: string;
  envTemperature: string;
  envMaxTokens: string;
  defaultDenyOutbound: boolean;
  allowedNetworkDestInput: string;
  allowedNetworkDest: string[];
  dataClassificationInput: string;
  dataClassification: string[];
  logRedactionInput: string;
  logRedaction: string[];
  retentionDays: string;
  encryptionInTransit: string;
  encryptionAtRest: string;
  loggingLevel: string;
  loggingFramework: string;
  enableMetrics: boolean;
  enableTracing: boolean;
  metricsEndpoint: string;
  logsEndpoint: string;
  enableAlerting: boolean;
  errorRateThreshold: string;
  responseTimeThreshold: string;
  availabilityThreshold: string;
}

// ── Props ─────────────────────────────────────────────────────────────────────

export interface PublishWizardProps {
  agentState: AgentCreationState;
  onBack: () => void;
  onPublish?: (publishData: Record<string, unknown>) => void;
}
