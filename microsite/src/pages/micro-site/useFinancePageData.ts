import type { ExplorePageData } from "./explorePageData.types";
import financeBanner from "./assert/finance_banner.png";
import settingsIcon from "./assert/settings-01.svg";
import strategyIcon from "./assert/strategy.svg";
import marketplaceIcon from "./assert/marketplace.svg";
import checkCircleIcon from "./assert/check-circle-broken.svg";
import financeRealTimeIntelligenceOutcomeImage from "./assert/outcome-finance-real-time-intelligence.png";
import financeAutonomousOperationsOutcomeImage from "./assert/outcome-finance-autonomous-operations.png";
import financeComplianceControlsOutcomeImage from "./assert/outcome-finance-compliance-controls.png";
import financeCfoVisibilityOutcomeImage from "./assert/outcome-finance-cfo-visibility.png";
import {
  financeExploreBackgroundImageSrc,
  sharedExploreBulletItems,
  sharedExploreDownArrowImageSrc,
  sharedExploreEngageImageSrc,
} from "./explorePageData.shared";

const useFinancePageData = (): ExplorePageData => {
  return {
    backgroundImageSrc: financeExploreBackgroundImageSrc,
    downArrowImageSrc: sharedExploreDownArrowImageSrc,
    ctaLabel: "Start Reinventing",
    agenticStats: [
      {
        value: "70%",
        description:
          "of finance functions will use AI for real-time decision-making by 2028.",
      },
      {
        value: "30%",
        description: "faster financial close with AI-enabled ERP by 2028.",
      },
      {
        value: "Only 9%",
        description: "of finance organizations are in the scaling phase of AI.",
      },
    ],
    hero: {
      kicker: "REINVENTION.AI | FINANCE",
      title: "From financial operations",
      subtitle: "to agentic finance.",
      description:
        "Reinventing enterprise finance through human-AI collaboration across planning, accounting, reporting, compliance, and operations - enabling finance organizations to operate with real-time intelligence and autonomous execution.",
      bannerSrc: financeBanner,
      bannerAlt: "",
    },
    agentic: {
      kicker: "THE AGENTIC AI SHIFT",
      title: "AI is no longer supporting finance. It is becoming",
      subtitle: "the operating model for finance.",
      description:
        "AI is fundamentally changing how financial operations are executed, how performance is managed, and how CFOs drive enterprise value.",
    },
    rebuild: {
      kicker: "REINVENTION.AI FOR FINANCE",
      title: "Not AI layered into finance. AI becoming the",
      subtitle: "intelligence system of finance.",
      description:
        "AI agents are deployed across planning, accounting, reporting, controls, and operations - transforming finance into a continuously learning, autonomous enterprise capability.",
    },
    rebuildModel: {
      wordPrefix: "Co-",
      wordGradient: "Execute",
      title: "AI moves finance from workflows to autonomy",
      description:
        "AI automates close, reconciliations, reporting, approvals, and finance workflows end-to-end.",
    },
    offerings: {
      kicker: "AI-NATIVE FINANCE OFFERINGS",
      title: "Five ways AI is reinventing finance.",
      description:
        "Each offering transforms a critical finance workstream into an AI-native operational capability - autonomous, measurable, continuously improving.",
      cards: [
        {
          id: "fin-offer-1",
          title: "AI-Powered Record-to-Report Transformation",
          description:
            "AI automates journal entries, reconciliations, and close activities - enabling faster and more accurate reporting.",
          iconSrc: settingsIcon,
        },
        {
          id: "fin-offer-2",
          title: "AI-Led Finance Modernization",
          description:
            "AI identifies automation opportunities across ERP, EPM, and finance operations to reduce complexity and cost.",
          iconSrc: strategyIcon,
        },
        {
          id: "fin-offer-3",
          title: "AI-Native Finance Data & Platforms",
          description:
            "AI enhances finance data platforms with near real-time reporting, self-service analytics, and predictive visibility.",
          iconSrc: marketplaceIcon,
        },
        {
          id: "fin-offer-4",
          title: "AI-Driven Controls & Quality Assurance",
          description:
            "AI continuously validates controls, reconciliations, and transactions to improve compliance and audit readiness.",
          iconSrc: checkCircleIcon,
        },
      ],
    },
    engage: {
      kicker: "HOW WE ENGAGE AND OPERATE",
      title: "From first AI agent to AI-native finance.",
      description:
        "Reinvention.AI accelerates every stage - from your first autonomous finance use case to fully AI-native finance operations.",
      cardTitle: "Scale Across Functions",
      cardImageSrc: sharedExploreEngageImageSrc,
      cardImageAlt: "Reinvention AI finance experience",
      bulletItems: [
        "Roll out AI across close, FP&A, P2P, and O2C",
        "Connect AI agents to enterprise systems",
        "Build reusable AI finance patterns",
      ],
    },
    outcomes: {
      kicker: "OUTCOMES",
      title: "Four outcomes that define AI-native finance.",
      description:
        "This is what AI-native finance looks like: autonomous, continuously improving, insight-led operations at enterprise scale.",
      cards: [
        {
          id: "finance-outcome-1",
          number: "01",
          title: "AI-driven finance velocity that compounds",
          description:
            "Your finance organization closes faster every cycle - structurally, not occasionally.",
          metrics: [
            { value: "25-50%", label: "Faster Close Cycles" },
            { value: "30-50%", label: "Reduction In Reconciliation Effort" },
          ],
          imageSrc: financeRealTimeIntelligenceOutcomeImage,
          imageAlt: "AI-driven finance velocity",
        },
        {
          id: "finance-outcome-2",
          number: "02",
          title: "AI enables finance to move at business speed",
          description:
            "Finance responds faster to changing cost, cash, and performance conditions.",
          metrics: [
            { value: "~30%+", label: "Faster Planning Cycles" },
            { value: "Real-time", label: "Forecast Updates Continuously" },
          ],
          imageSrc: financeAutonomousOperationsOutcomeImage,
          imageAlt: "Finance moves at business speed",
        },
        {
          id: "finance-outcome-3",
          number: "03",
          title: "AI-powered finance operations that scale efficiently",
          description:
            "Teams spend less time processing transactions and more time driving insight.",
          metrics: [
            { value: "40-60%", label: "Reduction In Manual Finance Work" },
            { value: "Significant", label: "Increase In Touchless Processing" },
          ],
          imageSrc: financeComplianceControlsOutcomeImage,
          imageAlt: "Finance operations that scale efficiently",
        },
        {
          id: "finance-outcome-4",
          number: "04",
          title: "AI transforms finance into a strategic business partner",
          description:
            "Finance evolves from reporting history to shaping future enterprise decisions.",
          metrics: [
            { value: "Improved", label: "Audit Readiness And Transparency" },
            { value: "Stronger", label: "Visibility Into Financial Risk" },
          ],
          imageSrc: financeCfoVisibilityOutcomeImage,
          imageAlt: "Strategic finance business partner",
        },
      ],
    },
    businessCase: {
      kicker: "BUSINESS CASE",
      title: "From finance cost center to AI-powered enterprise value.",
      description:
        "Traditional finance transformation creates temporary efficiency gains. AI-native finance creates continuously compounding intelligence.",
      items: [
        {
          id: "finance-bc-1",
          category: "AI-DRIVEN FINANCE VELOCITY",
          value: "1.3-2x",
          description:
            "Faster close, reporting, and planning cycles across the enterprise",
          metrics: [
            { label: "Close cycle", value: "8-10 days  3-5 days" },
            { label: "Reporting cycle", value: "Weeks  Days" },
            { label: "Planning cycle", value: "Static  Continuous" },
          ],
        },
        {
          id: "finance-bc-2",
          category: "AI-POWERED OPERATIONAL EFFICIENCY",
          value: "30-50%",
          description:
            "Reduction in manual finance effort across high-volume operations",
          metrics: [
            { label: "Finance operations", value: "Manual-heavy  Automated" },
            { label: "Reconciliation effort", value: "High  Reduced" },
            { label: "Data preparation", value: "~50-60% effort  ~20-30%" },
          ],
        },
        {
          id: "finance-bc-3",
          category: "AI-DRIVEN STRATEGIC VALUE",
          value: "Real-time",
          description:
            "Finance becomes a real-time strategic advisor to the enterprise",
          metrics: [
            { label: "Finance role", value: "Reporting  Insight & advisory" },
            { label: "Decision support", value: "Periodic  Continuous" },
            { label: "Business visibility", value: "Delayed  Real-time" },
          ],
        },
      ],
    },
    nextStep: {
      kicker: "HOW WE START",
      title: "Step into AI-native finance.",
      description:
        "The organizations that operationalize AI-native finance fastest will build structural advantages in cost, speed, and insight.",
      cards: [
        {
          id: "finance-next-1",
          badge: "3-4 weeks",
          title: "Discover",
          description:
            "Define finance transformation ambition, identify priority AI use cases, assess readiness, and create the activation roadmap.",
          number: "01",
        },
        {
          id: "finance-next-2",
          badge: "8-12 weeks",
          title: "Activate",
          description:
            "Deploy Reinvention.AI across finance processes and activate AI-driven dashboards and controls.",
          number: "02",
          isActive: true,
        },
        {
          id: "finance-next-3",
          badge: "Ongoing",
          title: "Scale",
          description:
            "Expand AI across finance operations, shared services, and enterprise workflows with continuously improving autonomous execution.",
          number: "03",
        },
      ],
    },
  };
};

export default useFinancePageData;