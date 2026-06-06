import type { AgentCreationState } from "./types";
import type { AgentStatusResponse } from "../../api/agent-api";

export function generateManifest(
  state: AgentCreationState,
  _agentId?: string,
  agentResponse?: AgentStatusResponse,
): Record<string, unknown> {
  const deployUrl = agentResponse?.deploy_url ?? state.deployUrl ?? "";
  const baseUrl = deployUrl.replace(/\/?$/, "");

  return {
    assetType: "Agent",
    contributionType: "Deployed",
    stepName: state.agentName,
    description: state.agentDescription,
    version: state.version || "1.0.0",
    publisher: state.publisher || "Canvas",
    license: state.license || "Proprietary",
    lastUpdated: new Date().toISOString().split("T")[0],
    domain: state.domain?.filter(Boolean) ?? [],
    department: state.department || "Canvas",
    capabilities: state.capabilities?.filter(Boolean) ?? [],
    integration: state.integration?.filter(Boolean) ?? [],
    category: (state.category ?? []).filter(c => c.name),
    usecases: (state.usecases ?? []).filter(u => u.title),

    roiAndValue: {
      businessOutcomes: {
        expectedBusinessOutcome: state.roiBusinessOutcomes?.expectedBusinessOutcome ?? "",
        problemBeingSolved: state.roiBusinessOutcomes?.problemBeingSolved ?? "",
      },
      currentBaseline: {
        monthlyManualCost: state.roiCurrentBaseline?.monthlyManualCost ?? "",
        monthlyManualHours: state.roiCurrentBaseline?.monthlyManualHours ?? "",
      },
      pricing: {
        pricingModel: state.roiPricing?.pricingModel ?? "",
        basePrice: state.roiPricing?.basePrice ?? "",
        pricePerRun: state.roiPricing?.pricePerRun ?? "",
        timeSavedPerRun: state.roiPricing?.timeSavedPerRun ?? "",
        estimatedRunsPerMonth: state.roiPricing?.estimatedRunsPerMonth ?? "",
        estimatedMonthlyPrice: state.roiPricing?.estimatedMonthlyPrice ?? "",
        benefits: { label: "", value: [] },
        costBreakdown: { compute: "", apiCalls: "", storage: "", support: "" },
      },
      roi: {
        roiImpactSummary: state.roiImpactSummary ?? "",
        monthlyCostSaved: state.roiCurrentBaseline?.monthlyManualCost ?? "",
        hoursSavedPerMonth: state.roiCurrentBaseline?.monthlyManualHours ?? "",
        calculatedRoi: "",
        errorReduction: state.roiErrorReduction ?? "",
        paybackPeriod: state.roiPaybackPeriod ?? "",
        adoptionRate: "",
        satisfaction: "",
      },
    },

    validations: {
      audience: state.audience ?? [],
      complianceChecks: [],
    },

    catalogPolicies: {
      media: {
        coverImage: state.catalogMedia?.coverImage ?? "",
        galleryImages: state.catalogMedia?.galleryImages ?? [],
        demoVideo: state.catalogMedia?.demoVideo ?? "",
        architecturalDiagram: state.catalogMedia?.architecturalDiagram ?? "",
      },
      documentation: {
        wiki: state.catalogDocumentation?.wiki ?? "",
        userGuide: state.catalogDocumentation?.userGuide ?? "",
        apiDocumentation: state.catalogDocumentation?.apiDocumentation ?? "",
      },
      metricsandAnalytics: {
        roiMetrics: "",
        usageMetrics: "",
        slaDefinitions: "",
        costModel: "",
      },
      metaData: {
        tagsAndkeywords: state.catalogMetaData?.tagsAndkeywords ?? "",
        ownerContact: state.catalogMetaData?.ownerContact ?? "",
        supportChannel: state.catalogMetaData?.supportChannel ?? "",
      },
    },

    performance_stats: state.performanceStats ?? [],

    usage: {
      rating: "",
      total_runs: "0",
    },

    input_output: {
      input: {
        methods: ["POST"],
        content_type: "application/json",
        input_prompt: {
          chat_test: {
            endpoint: `${baseUrl}/execute`,
            method: "POST",
            request_body: { message: "Hello, what can you help me with?" },
          },
        },
        input_parameters: {
          required: [
            { name: "message", type: "String", description: "Input message for the agent" },
          ],
          optional: [
            { name: "session_id", type: "String", description: "Session identifier for conversational context", default: "NA" },
          ],
        },
      },
      output: {
        output_schema: {
          type: "object",
          properties: {
            response: { type: "string", description: "Agent response text" },
            metadata: { type: "object", description: "Additional execution metadata" },
          },
          required: ["response"],
        },
      },
    },

    deployment: {
      service_endpoint: {
        base_url: baseUrl,
        protocol: "https",
        port: "443",
        timeout: { connect_seconds: "10", read_seconds: "60" },
        retry_policy: { max_attempts: "3", backoff_multiplier: "2", initial_delay_seconds: "1" },
      },
      invocation_endpoint: { type: "http", route: "/execute" },
      rate_limit: {
        requests_per_minute: "120",
        requests_per_hour: "5000",
        requests_per_day: "50000",
        burst_limit: "20",
        throttle_on_exceed: "true",
      },
      error_handling: {
        retryable_status_codes: [429, 500, 502, 503, 504],
        non_retryable_status_codes: [400, 401, 403, 404],
        error_mapping: {
          "400": "Bad Request: Invalid input parameters",
          "401": "Unauthorized: Authentication required",
          "403": "Forbidden: Insufficient permissions",
          "404": "Not Found: Endpoint does not exist",
          "429": "Rate Limit Exceeded: Please retry after some time",
          "500": "Internal Server Error: An unexpected error occurred",
          "503": "Service Unavailable: The service is temporarily unavailable",
        },
      },
      health: {
        readiness: { path: "/health/ready", method: "GET", initial_delay_seconds: "10", timeout_seconds: "5", expected_status_code: "200" },
        liveness: { path: "/health/live", method: "GET", period_seconds: "30", timeout_seconds: "5", failure_threshold: "3" },
      },
      hasUI: {
        enabled: false,
        config: {
          authentication: {
            type: "oauth2",
            required: true,
            headerName: "Authorization",
            prefix: "Bearer",
            tokenEndpoint: "",
            alternativeSchemes: [
              { type: "oauth2", location: "header", headerName: "Authorization", grantType: "client_credentials", scope: "agent:read agent:write" },
            ],
          },
        },
      },
    },
  };
}

export function downloadManifest(state: AgentCreationState, agentId?: string, agentResponse?: AgentStatusResponse): void {
  const manifest = generateManifest(state, agentId, agentResponse);
  const json = JSON.stringify(manifest, null, 2);
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${state.agentName.replace(/\s+/g, "_").toLowerCase() || "agent"}_manifest.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
