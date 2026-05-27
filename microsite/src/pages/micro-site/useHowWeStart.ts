export interface HowWeStartStepItem {
  id: string;
  duration: string;
  title: string;
  description: string;
  highlighted?: boolean;
  watermark?: string;
}

const howWeStartSteps: HowWeStartStepItem[] = [
  {
    id: "discover",
    duration: "3-4 weeks",
    title: "Discover",
    description:
      "Frame the AI-native ambition, prioritize agentic use cases, assess readiness and create the 90-day activation business case.",
  },
  {
    id: "activate",
    duration: "8-12 weeks",
    title: "Activate",
    description:
      "Deploy Reinvention.AI, integrate with systems, run the first live agentic use case and activate executive dashboards.",
    highlighted: true,
    watermark: "02",
  },
  {
    id: "scale",
    duration: "Ongoing",
    title: "Scale",
    description:
      "Expand multi-agent architecture, activate the AI-native operating model and run continuous reinvention cycles.",
  },
];

export const useHowWeStart = (): HowWeStartStepItem[] => {
  return howWeStartSteps;
};

export default useHowWeStart;
