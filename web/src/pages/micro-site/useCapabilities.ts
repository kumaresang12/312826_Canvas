export type CapabilityKey = "bulb" | "agent" | "grid" | "gear";

export interface Capability {
  id: string;
  key: CapabilityKey;
  title: string;
  description: string;
  isActive?: boolean;
}

// Simple mock data for the capabilities rail. Replace with real data or a fetch later.
export const useCapabilities = (): Capability[] => {
  return [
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
};

export default useCapabilities;
