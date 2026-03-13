/**
 * Development-only fixture data for marketplace similar-agents fallback.
 *
 * These entries are displayed in the UI when the backend returns no similar
 * agents for a selected agent (i.e. the `similarAgents` serial-number list is
 * empty or none of the serials resolve to known agents).
 *
 * They are intentionally kept out of production bundles via the
 * `import.meta.env.DEV` guard in the consuming components — Vite will
 * tree-shake the import entirely in production builds.
 *
 * TODO: Remove these fixtures once the backend populates `similarAgents` on
 * marketplace agent records.  Do NOT add new callers in production paths.
 */

// ---------------------------------------------------------------------------
// AgentMarketplacePanel fixtures (serials 10001–10005)
// ---------------------------------------------------------------------------

export const DUMMY_PANEL_SIMILAR_AGENTS = [
  {
    id: 'dummy-outage-detection-response-agent',
    serialNumber: 10001,
    name: 'Dummy Similar Agent',
    description:
      'Automatically detect, classify, and prioritize outages using smart meter data and weather feeds.',
    category: 'HR',
    rating: 4.8,
    userCount: 28400,
    price: '$38 per month',
    isInstalled: false,
    similarAgents: [],
    details: {
      stepName: 'Outage Detection & Response Agent',
      description:
        'Automatically detect, classify, and prioritize outages using smart meter data and weather feeds.',
      about:
        'Enterprise-grade outage response agent for faster triage and restoration coordination.',
      capabilities: ['Real-time Monitoring', 'Predictive Analytics', 'SCADA Integration'],
      useCases: ['Outage classification', 'Priority restoration planning'],
      performanceStats: [
        { label: 'Accuracy', value: '99%' },
        { label: 'Speed', value: '1.2s' },
        { label: 'Reliability', value: '98.8%' },
      ],
      integrations: ['SCADA', 'OMS', 'Weather API'],
      tags: ['scada', 'oms'],
      configureInputs: [],
      configureOutputs: [],
      provider: 'Google',
      model: 'Gemini',
    },
  },
  {
    id: 'dummy-load-forecasting-copilot',
    serialNumber: 10002,
    name: 'Load Forecasting Copilot',
    description:
      'Generate 24-hour and seasonal load forecasts using historical demand, temperature, and event data.',
    category: 'Sales',
    rating: 4.7,
    userCount: 15200,
    price: '$25 per month',
    isInstalled: false,
    similarAgents: [],
    details: {
      stepName: 'Load Forecasting Copilot',
      description:
        'Generate 24-hour and seasonal load forecasts using historical demand, temperature, and event data.',
      about: 'Forecast assistant for better grid balancing and peak preparedness.',
      capabilities: ['Predictive Analytics', 'Demand Forecasting', 'Weather-Aware Modeling'],
      useCases: ['Day-ahead planning', 'Seasonal demand outlook'],
      performanceStats: [
        { label: 'Accuracy', value: '99%' },
        { label: 'Speed', value: '1.8s' },
        { label: 'Reliability', value: '98.6%' },
      ],
      integrations: ['EMS', 'Weather API'],
      tags: ['ems', 'weather'],
      configureInputs: [],
      configureOutputs: [],
      provider: 'Accenture',
      model: 'GPT-4o',
    },
  },
  {
    id: 'dummy-distribution-fault-locator',
    serialNumber: 10003,
    name: 'Distribution Fault Locator',
    description:
      'Pinpoint fault locations on distribution feeders using impedance analysis and sensor telemetry.',
    category: 'Finance',
    rating: 4.6,
    userCount: 11800,
    price: '$22 per month',
    isInstalled: false,
    similarAgents: [],
    details: {
      stepName: 'Distribution Fault Locator',
      description:
        'Pinpoint fault locations on distribution feeders using impedance analysis and sensor telemetry.',
      about: 'Speeds up field dispatch by narrowing likely fault locations in near real-time.',
      capabilities: ['Fault Analytics', 'Telemetry Correlation', 'Grid Event Detection'],
      useCases: ['Feeder fault localization', 'Dispatch prioritization'],
      performanceStats: [
        { label: 'Accuracy', value: '99%' },
        { label: 'Speed', value: '2.4s' },
        { label: 'Reliability', value: '98.4%' },
      ],
      integrations: ['SCADA', 'GIS'],
      tags: ['scada', 'gis'],
      configureInputs: [],
      configureOutputs: [],
      provider: 'Microsoft',
      model: 'Claude 3.5',
    },
  },
  {
    id: 'dummy-customer-billing-inquiry-agent',
    serialNumber: 10004,
    name: 'Customer Billing Inquiry Agent',
    description:
      'Resolve billing questions, payment arrangements, and account disputes with intelligent case routing.',
    category: 'HR',
    rating: 4.9,
    userCount: 42300,
    price: '$52 per month',
    isInstalled: false,
    similarAgents: [],
    details: {
      stepName: 'Customer Billing Inquiry Agent',
      description:
        'Resolve billing questions, payment arrangements, and account disputes with intelligent case routing.',
      about: 'Improves customer issue resolution with guided workflows and context-aware routing.',
      capabilities: ['Case Routing', 'Sentiment Analysis', 'NLP'],
      useCases: ['Billing inquiry handling', 'Dispute management'],
      performanceStats: [
        { label: 'Accuracy', value: '99%' },
        { label: 'Speed', value: '3.0s' },
        { label: 'Reliability', value: '98.8%' },
      ],
      integrations: ['CIS', 'IVR', 'Salesforce'],
      tags: ['cis', 'ivr'],
      configureInputs: [],
      configureOutputs: [],
      provider: 'AWS',
      model: 'Bedrock',
    },
  },
  {
    id: 'dummy-outage-communication-bot',
    serialNumber: 10005,
    name: 'Outage Communication Bot',
    description:
      'Send proactive ETR updates, restoration notifications, and safety alerts to affected customers.',
    category: 'Sales',
    rating: 4.7,
    userCount: 35600,
    price: '$46 per month',
    isInstalled: false,
    similarAgents: [],
    details: {
      stepName: 'Outage Communication Bot',
      description:
        'Send proactive ETR updates, restoration notifications, and safety alerts to affected customers.',
      about: 'Automates timely outage communication across channels to reduce call volume.',
      capabilities: ['Multi-channel Notifications', 'Customer Segmentation', 'Status Broadcasting'],
      useCases: ['Proactive outage messaging', 'Restoration updates'],
      performanceStats: [
        { label: 'Accuracy', value: '99%' },
        { label: 'Speed', value: '3.6s' },
        { label: 'Reliability', value: '98.6%' },
      ],
      integrations: ['OMS', 'CIS', 'SMS Gateway'],
      tags: ['oms', 'cis'],
      configureInputs: [],
      configureOutputs: [],
      provider: 'OpenAI',
      model: 'Llama 3',
    },
  },
];

// ---------------------------------------------------------------------------
// AgentMarketplaceGrid fixtures (serials 20001–20005)
// ---------------------------------------------------------------------------

export const DUMMY_GRID_SIMILAR_AGENTS = [
  {
    id: 'dummy-grid-outage-detection-response-agent',
    serialNumber: 20001,
    name: 'Dummy Similar Agent',
    description:
      'Automatically detect, classify, and prioritize outages using smart meter data and weather feeds.',
    category: 'Grid Operations',
    rating: 4.8,
    status: 'available',
    price: '$38 per month',
    similarAgents: [],
    details: {
      about:
        'Enterprise-grade outage response agent for faster triage and restoration coordination.',
      capabilities: ['Real-time Monitoring', 'Predictive Analytics', 'SCADA Integration'],
      useCases: ['Outage classification', 'Priority restoration planning'],
      performanceStats: [
        { label: 'Accuracy', value: '99%' },
        { label: 'Speed', value: '1.2s' },
        { label: 'Reliability', value: '98.8%' },
      ],
      integrations: ['SCADA', 'OMS', 'Weather API'],
      configureInputs: [],
      configureOutputs: [],
    },
  },
  {
    id: 'dummy-grid-load-forecasting-copilot',
    serialNumber: 20002,
    name: 'Load Forecasting Copilot',
    description:
      'Generate 24-hour and seasonal load forecasts using historical demand, temperature, and event data.',
    category: 'Grid Operations',
    rating: 4.7,
    status: 'available',
    price: '$25 per month',
    similarAgents: [],
    details: {
      about: 'Forecast assistant for better grid balancing and peak preparedness.',
      capabilities: ['Predictive Analytics', 'Demand Forecasting', 'Weather-Aware Modeling'],
      useCases: ['Day-ahead planning', 'Seasonal demand outlook'],
      performanceStats: [
        { label: 'Accuracy', value: '99%' },
        { label: 'Speed', value: '1.8s' },
        { label: 'Reliability', value: '98.6%' },
      ],
      integrations: ['EMS', 'Weather API'],
      configureInputs: [],
      configureOutputs: [],
    },
  },
  {
    id: 'dummy-grid-distribution-fault-locator',
    serialNumber: 20003,
    name: 'Distribution Fault Locator',
    description:
      'Pinpoint fault locations on distribution feeders using impedance analysis and sensor telemetry.',
    category: 'Grid Operations',
    rating: 4.6,
    status: 'available',
    price: '$22 per month',
    similarAgents: [],
    details: {
      about: 'Speeds up field dispatch by narrowing likely fault locations in near real-time.',
      capabilities: ['Fault Analytics', 'Telemetry Correlation', 'Grid Event Detection'],
      useCases: ['Feeder fault localization', 'Dispatch prioritization'],
      performanceStats: [
        { label: 'Accuracy', value: '99%' },
        { label: 'Speed', value: '2.4s' },
        { label: 'Reliability', value: '98.4%' },
      ],
      integrations: ['SCADA', 'GIS'],
      configureInputs: [],
      configureOutputs: [],
    },
  },
  {
    id: 'dummy-grid-customer-billing-inquiry-agent',
    serialNumber: 20004,
    name: 'Customer Billing Inquiry Agent',
    description:
      'Resolve billing questions, payment arrangements, and account disputes with intelligent case routing.',
    category: 'Customer Service',
    rating: 4.9,
    status: 'available',
    price: '$52 per month',
    similarAgents: [],
    details: {
      about: 'Improves customer issue resolution with guided workflows and context-aware routing.',
      capabilities: ['Case Routing', 'Sentiment Analysis', 'NLP'],
      useCases: ['Billing inquiry handling', 'Dispute management'],
      performanceStats: [
        { label: 'Accuracy', value: '99%' },
        { label: 'Speed', value: '3.0s' },
        { label: 'Reliability', value: '98.8%' },
      ],
      integrations: ['CIS', 'IVR', 'Salesforce'],
      configureInputs: [],
      configureOutputs: [],
    },
  },
  {
    id: 'dummy-grid-outage-communication-bot',
    serialNumber: 20005,
    name: 'Outage Communication Bot',
    description:
      'Send proactive ETR updates, restoration notifications, and safety alerts to affected customers.',
    category: 'Customer Service',
    rating: 4.7,
    status: 'available',
    price: '$46 per month',
    similarAgents: [],
    details: {
      about: 'Automates timely outage communication across channels to reduce call volume.',
      capabilities: ['Multi-channel Notifications', 'Customer Segmentation', 'Status Broadcasting'],
      useCases: ['Proactive outage messaging', 'Restoration updates'],
      performanceStats: [
        { label: 'Accuracy', value: '99%' },
        { label: 'Speed', value: '3.6s' },
        { label: 'Reliability', value: '98.6%' },
      ],
      integrations: ['OMS', 'CIS', 'SMS Gateway'],
      configureInputs: [],
      configureOutputs: [],
    },
  },
];
