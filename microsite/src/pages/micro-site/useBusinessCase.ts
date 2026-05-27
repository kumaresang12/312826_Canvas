export interface BusinessCaseMetric {
  label: string;
  value: string;
}

export interface BusinessCaseCardItem {
  id: string;
  category: string;
  value: string;
  description: string;
  metrics: BusinessCaseMetric[];
}

const businessCaseCards: BusinessCaseCardItem[] = [
  {
    id: "bc-1",
    category: "DELIVERY VELOCITY",
    value: "2–5×",
    description: "Faster software delivery across the Digital Core",
    metrics: [
      { label: "Feature cycle", value: "8–12 wks →2–3 wks" },
      { label: "PR cycle", value: "9.6 days → 2.4 days" },
      { label: "Deployment", value: "10× increase" },
    ],
  },
  {
    id: "bc-2",
    category: "OPERATIONAL EFFICIENCY",
    value: "40–60%",
    description: "Reduction in IT operational cost and overhead",
    metrics: [
      { label: "MTTR", value: "Hours-days → minutes" },
      { label: "P1 incidents", value: "−68% target reduction" },
      { label: "Engineer toil", value: "−60% → <15%" },
    ],
  },
  {
    id: "bc-3",
    category: "STRATEGIC ADVANTAGE",
    value: "Permanent",
    description: "Structural advantage that compounds every cycle",
    metrics: [
      { label: "Modernization", value: "5–7 yrs → 12–24 month" },
      { label: "Talent output", value: "Agents multiply output" },
      { label: "ROI visibility", value: "Quarterly → always-on" },
    ],
  },
];

export const useBusinessCase = (): BusinessCaseCardItem[] => {
  return businessCaseCards;
};

export default useBusinessCase;
