import React, { useState } from "react";
import { LuCheck, LuSparkles } from "react-icons/lu";

import { STEPS, type PublishStep, type PublishWizardProps, type ListingState, type RoiState, type CatalogState, type TechnicalState, type DeploymentState } from "./types";
import ListingStep    from "./steps/ListingStep";
import RoiStep        from "./steps/RoiStep";
import CatalogStep    from "./steps/CatalogStep";
import TechnicalStep  from "./steps/TechnicalStep";
import DeploymentStep from "./steps/DeploymentStep";

export type { PublishWizardProps };

export const PublishWizard: React.FC<PublishWizardProps> = ({
  agentState,
  onBack,
  onPublish,
}) => {
  const [currentStep, setCurrentStep] = useState<PublishStep>("listing");
  const [completedSteps, setCompletedSteps] = useState<Set<PublishStep>>(new Set());
  const bodyRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
  }, [currentStep]);

  const [listing, setListing] = useState<ListingState>({
    assetType: "agent",
    contributionType: "source-code",
    listingName: agentState.agentName ?? "",
    description: agentState.agentDescription ?? "",
    version: "1.0.0",
    publisher: "",
    license: "Proprietary",
    lastUpdated: new Date().toISOString().slice(0, 10),
    department: "",
    domainInput: "",
    domainTags: [],
    capabilitiesInput: "",
    capabilitiesTags: [],
    integrationsInput: "",
    integrationsTags: [],
    categories: [{ name: "Functions", valuesInput: "", values: [] }],
    useCases: [{ title: "", description: "" }],
    tagsKeywords: "",
    ownerContact: "",
    supportChannel: "",
    shortTagline: "",
    tags: "",
    visibility: "organization",
    iconUrl: "",
    screenshotUrls: "",
  });

  const [roi, setRoi] = useState<RoiState>({
    expectedOutcome: agentState.roiBusinessOutcomes?.expectedBusinessOutcome ?? "",
    problemSolved: agentState.roiBusinessOutcomes?.problemBeingSolved ?? "",
    currentMonthlyCost: "",
    currentMonthlyHours: "",
    pricingModel: "subscription",
    basePrice: "",
    pricePerRun: "",
    timeSavedPerRun: "",
    estimatedRunsPerMonth: "",
    tierLabel: "",
    tierBenefitsInput: "",
    tierBenefits: [],
    costCompute: "",
    costApiCalls: "",
    costStorage: "",
    costSupport: "",
    roiSummary: "",
    monthlyCostSaved: "",
    hoursSavedPerMonth: "",
    calculatedRoi: "",
    errorReduction: "",
    paybackPeriod: "",
    adoptionRate: "",
    satisfaction: "",
    usageRating: "",
    totalRuns: "",
    performanceStats: [
      { name: "Accuracy",    value: "" },
      { name: "Speed",       value: "" },
      { name: "Reliability", value: "" },
    ],
  });

  const [catalog, setCatalog] = useState<CatalogState>({
    wikiOverview: "",
    userGuide: "",
    apiDocumentation: "",
    slaDefinitions: "",
    costModel: "",
    roiMetricsFile: "",
    usageMetricsFile: "",
    audience: "internal",
    complianceCheckInput: "",
    complianceChecks: [],
    coverImage: "",
    demoVideo: "",
    architecturalDiagram: "",
    galleryImagesInput: "",
    galleryImages: [],
    category: "",
    subcategory: "",
    complianceStandards: "",
    dataHandling: "",
    piiHandling: "redact",
    licenseType: "mit",
    documentation: "",
  });

  const [technical, setTechnical] = useState<TechnicalState>({
    repositoryUrl: "",
    branch: "",
    commit: "",
    artifactPath: "",
    dependentAgentsInput: "",
    dependentAgents: [],
    dependentToolsInput: "",
    dependentTools: [],
    pythonPackagesInput: "",
    pythonPackages: [],
    runtimeName: "",
    language: "",
    pythonVersion: "",
    mainModule: "",
    port: "",
    imageReference: "",
    cpu: "",
    memory: "",
    invokeTimeout: "",
    maxInFlight: "",
    supportedPlatformsInput: "",
    supportedPlatforms: [],
    selectedPlatform: "aws agentcore",
    httpMethods: ["GET", "POST"],
    contentType: "",
    chatTestEndpoint: "",
    chatMethod: "POST",
    chatRequestBody: "",
    requiredParams: [{ name: "message", type: "String", description: "" }],
    optionalParams: [],
    outputSchema: "",
    entrypointType: "",
    entrypointRoute: "",
    healthRoute: "",
    configParams: [],
    requiredSecrets: [],
  });

  const [deployment, setDeployment] = useState<DeploymentState>({
    baseUrl: "",
    protocol: "https",
    port: "",
    connectTimeout: "",
    readTimeout: "",
    retryMaxAttempts: "",
    backoffMultiplier: "",
    initialDelay: "",
    invocationType: "sync",
    invocationRoute: "/invoke",
    ratePerMinute: "",
    ratePerHour: "",
    ratePerDay: "",
    burstLimit: "",
    throttleWhenExceeded: false,
    retryableCodesInput: "",
    retryableCodes: [],
    nonRetryableCodesInput: "",
    nonRetryableCodes: [],
    errorMessages: { "400": "", "401": "", "403": "", "404": "", "429": "", "500": "", "503": "" },
    readinessPath: "/ready",
    readinessMethod: "GET",
    readinessInitialDelay: "5",
    readinessTimeout: "3",
    readinessExpectedCode: "200",
    livenessPath: "/health",
    livenessMethod: "GET",
    livenessPeriod: "10",
    livenessTimeout: "3",
    failureThreshold: "3",
    exposeHostedUi: false,
    envProvider: "Anthropic",
    envEndpoint: "",
    envApiKeyRef: "",
    envApiVersion: "200k tokens",
    envModelDeployment: "claude-sonnet-4-6",
    envTemperature: "0.3",
    envMaxTokens: "4096",
    defaultDenyOutbound: true,
    allowedNetworkDestInput: "",
    allowedNetworkDest: [],
    dataClassificationInput: "",
    dataClassification: [],
    logRedactionInput: "",
    logRedaction: [],
    retentionDays: "30",
    encryptionInTransit: "TLS 1.2+",
    encryptionAtRest: "AES-256",
    loggingLevel: "info",
    loggingFramework: "structlog",
    enableMetrics: true,
    enableTracing: true,
    metricsEndpoint: "",
    logsEndpoint: "",
    enableAlerting: true,
    errorRateThreshold: "1%",
    responseTimeThreshold: "30s",
    availabilityThreshold: "99.5%",
  });

  const stepOrder = STEPS.map(s => s.key);
  const currentIndex = stepOrder.indexOf(currentStep);
  const isFirst = currentIndex === 0;
  const isLast  = currentIndex === stepOrder.length - 1;
  const pct = Math.round((completedSteps.size / stepOrder.length) * 100);

  const goTo = (step: PublishStep) => {
    const idx = stepOrder.indexOf(step);
    setCompletedSteps(new Set(stepOrder.slice(0, idx)));
    setCurrentStep(step);
  };

  const handleNext = () => {
    if (isLast) {
      onPublish?.({ listing, roi, catalog, technical, deployment });
    } else {
      setCompletedSteps(prev => new Set([...prev, currentStep]));
      setCurrentStep(stepOrder[currentIndex + 1]);
    }
  };

  const handleBack = () => {
    if (!isFirst) {
      const prevStep = stepOrder[currentIndex - 1];
      setCompletedSteps(prev => { const next = new Set(prev); next.delete(prevStep); return next; });
      setCurrentStep(prevStep);
    }
  };

  const renderStep = () => {
    switch (currentStep) {
      case "listing":    return <ListingStep   value={listing}    onChange={setListing} />;
      case "roi":        return <RoiStep       value={roi}        onChange={setRoi} />;
      case "catalog":    return <CatalogStep   value={catalog}    onChange={setCatalog} />;
      case "technical":  return <TechnicalStep value={technical}  onChange={setTechnical} />;
      case "deployment": return (
        <DeploymentStep
          value={deployment}
          onChange={setDeployment}
          review={{
            listingName:   listing.listingName,
            version:       listing.version,
            publisher:     listing.publisher,
            pricingModel:  roi.pricingModel,
            basePrice:     roi.basePrice,
            language:      technical.language,
            pythonVersion: technical.pythonVersion,
            runtimeName:   technical.runtimeName,
            audience:      catalog.audience,
          }}
        />
      );
    }
  };

  const currentStepMeta = STEPS.find(s => s.key === currentStep)!;

  return (
    <div className="pub-wizard">
      <aside className="pub-wizard__sidebar">
        <div className="pub-wizard__sidebar-header">
          <span className="pub-wizard__sidebar-super">PUBLISHING WIZARD</span>
          <h3 className="pub-wizard__sidebar-title">Marketplace listing</h3>
        </div>
        <nav className="pub-wizard__sidebar-steps">
          {STEPS.map((step) => {
            const isActive    = step.key === currentStep;
            const isCompleted = completedSteps.has(step.key);
            return (
              <button key={step.key} type="button"
                className={["pub-wizard__nav-step", isActive ? "pub-wizard__nav-step--active" : "", isCompleted ? "pub-wizard__nav-step--completed" : ""].join(" ").trim()}
                onClick={() => goTo(step.key)}>
                <span className="pub-wizard__nav-dot" aria-hidden="true" />
                <span className="pub-wizard__nav-label">{step.label}</span>
                {isCompleted && <LuCheck size={13} strokeWidth={2.5} className="pub-wizard__nav-check" />}
              </button>
            );
          })}
        </nav>
        <div className="pub-wizard__strength">
          <span className="pub-wizard__strength-label">PROFILE STRENGTH</span>
          <div className="pub-wizard__strength-track">
            <div className="pub-wizard__strength-fill" style={{ width: `${pct}%` }} />
          </div>
          <span className="pub-wizard__strength-pct">{pct}% complete</span>
        </div>
      </aside>

      <div className="pub-wizard__main">
        <div className="pub-wizard__topbar">
          <nav className="pub-wizard__breadcrumb">
            <span className="pub-wizard__bc-item">Agent Studio</span>
            <span className="pub-wizard__bc-sep">/</span>
            <span className="pub-wizard__bc-item">Publish to Marketplace</span>
            <span className="pub-wizard__bc-sep">/</span>
            <span className="pub-wizard__bc-item pub-wizard__bc-item--active">{currentStepMeta.label}</span>
          </nav>
          <button type="button" className="pub-wizard__back-btn" onClick={onBack}>
            ← Back to Agent Builder
          </button>
        </div>
        <div ref={bodyRef} className="pub-wizard__body">
          {renderStep()}
        </div>
        <div className="pub-wizard__footer">
          <button type="button" className="pub-wizard__btn pub-wizard__btn--cancel" onClick={onBack}>
            Cancel
          </button>
          <div className="pub-wizard__footer-right">
            <button type="button" className="pub-wizard__btn pub-wizard__btn--secondary" onClick={handleBack} disabled={isFirst}>
              Previous
            </button>
            <button type="button" className="pub-wizard__btn pub-wizard__btn--secondary" onClick={() => onPublish?.({ draft: true })}>
              Save draft
            </button>
            <button type="button" className="pub-wizard__btn pub-wizard__btn--primary" onClick={handleNext}>
              {isLast
                ? <><LuSparkles size={14} style={{ marginRight: 6, verticalAlign: "middle" }} />Publish to Marketplace</>
                : "Continue"
              }
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PublishWizard;
