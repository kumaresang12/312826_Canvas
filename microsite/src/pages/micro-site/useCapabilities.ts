export type CapabilityKey = "bulb" | "agent" | "grid" | "gear";
export type CapabilitiesMode = "rail" | "offerings";

export interface Capability {
  id: string;
  key: CapabilityKey;
  title: string;
  description: string;
  isActive?: boolean;
}

// Simple mock data for the capabilities rail. Replace with real data or a fetch later.
const railCapabilities: Capability[] = [
    {
      id: "cap-1",
      key: "bulb",
      title: "Intelligent Strategy",
      description:
        "AI-Powered Strategy & Sensing: Strategy grounded in live intelligence, not periodic reports.",
    },
    {
      id: "cap-2",
      key: "agent",
      title: "Agentic Orchestration",
      description:
        "End-to-End Autonomous Execution: Governed, auditable, safe at enterprise scale.",
      isActive: true,
    },
    {
      id: "cap-3",
      key: "grid",
      title: "Marketplace",
      description:
        "Pre-Built Agentic Assets: Proven patterns deployed in days, not built in months.",
    },
    {
      id: "cap-4",
      key: "gear",
      title: "Enterprise Integration",
      description:
        "Seamless connectivity across systems, teams, and data for governed execution.",
    },
  ];

const offeringsCapabilities: Capability[] = [
  {
    id: "offer-1",
    key: "bulb",
    title: "Agentic SDLC Transformation",
    description: "AI-native ERP, cloud, data and platform transformation.",
  },
  {
    id: "offer-2",
    key: "agent",
    title: "AI-Powered Modernization",
    description:
      "Legacy stops defining your technology ceiling. Agents analyze, decompose and migrate in parallel.",
  },
  {
    id: "offer-3",
    key: "grid",
    title: "Platform Engineering with AI",
    description:
      "Platforms that build themselves. Observability that never sleeps. Developer self-service by default.",
  },
  {
    id: "offer-4",
    key: "gear",
    title: "Agentic Testing & Quality Engineering",
    description:
      "Quality is no longer a phase. It is continuous, autonomous and embedded in every delivery step.",
  },
];

export const useCapabilities = (mode: CapabilitiesMode = "rail"): Capability[] => {
  return mode === "offerings" ? offeringsCapabilities : railCapabilities;
};

export default useCapabilities;
