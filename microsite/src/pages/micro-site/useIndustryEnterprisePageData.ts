import type { ExplorePageData } from "./explorePageData.types";
import industryEnterpriseBanner from "./assert/industry_enterprise_banner.png";
import strategyIcon from "./assert/strategy.svg";
import agentIcon from "./assert/agent_icon.svg";
import cpuChipIcon from "./assert/cpu-chip-01.svg";
import settingsIcon from "./assert/settings-01.svg";
import industryGrowthVelocityOutcomeImage from "./assert/outcome-industry-growth-velocity.png";
import industryAutonomousOperationsOutcomeImage from "./assert/outcome-industry-autonomous-operations.png";
import industryDecisionSpeedOutcomeImage from "./assert/outcome-industry-decision-speed.png";
import industryEnterpriseValueOutcomeImage from "./assert/outcome-industry-enterprise-value.png";
import {
  industryEnterpriseExploreBackgroundImageSrc,
  sharedExploreBulletItems,
  sharedExploreDownArrowImageSrc,
  sharedExploreEngageImageSrc,
} from "./explorePageData.shared";

const useIndustryEnterprisePageData = (): ExplorePageData => {
  return {
    backgroundImageSrc: industryEnterpriseExploreBackgroundImageSrc,
    downArrowImageSrc: sharedExploreDownArrowImageSrc,
    ctaLabel: "Start Reinventing",
    agenticStats: [
      {
        value: "183%",
        description: "increase in enterprise disruption over the past 4 years.",
      },
      {
        value: "~80%",
        description:
          "of executives believe AI will drive enterprise reinvention.",
      },
      {
        value: ">40%",
        description: "of enterprise activities can be automated or augmented by AI.",
      },
    ],
    hero: {
      kicker: "REINVENTION.AI | INDUSTRY & ENTERPRISE",
      title: "From enterprise operations",
      subtitle: "to AI-native value chains.",
      description:
        "Reinventing enterprise value chains through human-AI collaboration across customer, operations, supply chain, finance, and service ecosystems - enabling enterprises to operate with autonomous execution and real-time intelligence.",
      bannerSrc: industryEnterpriseBanner,
      bannerAlt: "",
    },
    agentic: {
      kicker: "THE AGENTIC AI SHIFT",
      title: "AI is no longer optimizing functions. It is",
      subtitle: "orchestrating entire value chains.",
      description:
        "AI is fundamentally changing how enterprises operate - shifting organizations from siloed functions and workflows to AI-orchestrated, continuously optimizing enterprise systems.",
    },
    rebuild: {
      kicker: "REINVENTION.AI FOR INDUSTRY & ENTERPRISE",
      title: "Not AI added to the enterprise. AI becoming",
      subtitle: "the intelligence system of the enterprise.",
      description:
        "AI agents operate across customer, operations, supply chain, service, and finance workflows - transforming fragmented enterprises into continuously learning, autonomous value chains.",
    },
    rebuildModel: {
      wordPrefix: "Co-",
      wordGradient: "Execute",
      title: "AI transforms workflows into autonomous execution",
      description:
        "AI orchestrates execution across CRM, ERP, supply chain, and service systems - continuously and end-to-end.",
    },
    offerings: {
      kicker: "AI-NATIVE INDUSTRY & ENTERPRISE OFFERINGS",
      title: "Five ways AI is reinventing the enterprise.",
      description:
        "Each offering transforms a core enterprise value chain into an AI-native operational capability - autonomous, connected, measurable, and continuously improving.",
      cards: [
        {
          id: "ind-offer-1",
          title: "AI-Powered Value Chain Reinvention",
          description:
            "AI orchestrates Lead-to-Cash, Source-to-Pay, and Service-to-Revenue value chains end-to-end.",
          iconSrc: strategyIcon,
        },
        {
          id: "ind-offer-2",
          title: "AI-Driven Growth & Experience Transformation",
          description:
            "AI personalizes customer engagement, optimizes journeys, and connects sales, marketing, service, and fulfillment.",
          iconSrc: agentIcon,
        },
        {
          id: "ind-offer-3",
          title: "AI-Native Intelligent Operations",
          description:
            "AI transforms operations from reactive execution into predictive and autonomous enterprise performance.",
          iconSrc: cpuChipIcon,
        },
        {
          id: "ind-offer-4",
          title: "AI-Driven Enterprise Decisioning & Data",
          description:
            "AI creates a real-time enterprise intelligence layer for continuous, cross-functional decision-making.",
          iconSrc: settingsIcon,
        },
      ],
    },
    engage: {
      kicker: "HOW WE ENGAGE AND OPERATE",
      title: "From first agent to AI-native enterprise.",
      description:
        "Reinvention.AI accelerates every stage - from your first AI-powered workflow to a fully autonomous enterprise operating model.",
      cardTitle: "Scale Across Functions",
      cardImageSrc: sharedExploreEngageImageSrc,
      cardImageAlt: "Reinvention AI enterprise experience",
      bulletItems: [
        "Roll out AI across customer, operations, finance, and service workflows",
        "Connect AI agents to enterprise systems",
        "Build reusable AI patterns",
      ],
    },
    outcomes: {
      kicker: "OUTCOMES",
      title: "Four outcomes that define AI-native enterprises.",
      description:
        "This is what AI-native enterprise performance looks like: autonomous, continuously optimizing, insight-led value chains at enterprise scale.",
      cards: [
        {
          id: "industry-outcome-1",
          number: "01",
          title: "AI-powered growth velocity that compounds",
          description:
            "Your enterprise accelerates revenue growth continuously - not periodically.",
          metrics: [
            { value: "5-10%+", label: "Potential Revenue Uplift" },
            { value: "Faster", label: "Lead-To-Cash Execution" },
          ],
          imageSrc: industryGrowthVelocityOutcomeImage,
          imageAlt: "Growth velocity that compounds",
        },
        {
          id: "industry-outcome-2",
          number: "02",
          title: "AI-driven operations that run themselves",
          description:
            "Operations shift from reactive coordination to autonomous enterprise execution.",
          metrics: [
            { value: "15-30%", label: "Operational Efficiency Improvement" },
            { value: "10-20%", label: "Reduction In Operational Cost" },
          ],
          imageSrc: industryAutonomousOperationsOutcomeImage,
          imageAlt: "Operations that run themselves",
        },
        {
          id: "industry-outcome-3",
          number: "03",
          title: "AI decisioning at the speed of the business",
          description:
            "Enterprises move from static planning to real-time optimization.",
          metrics: [
            { value: "2-3x", label: "Faster Enterprise Decision Cycles" },
            { value: "Real-time", label: "Cross-Functional Visibility" },
          ],
          imageSrc: industryDecisionSpeedOutcomeImage,
          imageAlt: "AI decisioning at business speed",
        },
        {
          id: "industry-outcome-4",
          number: "04",
          title: "AI creates enterprise value leaders can see",
          description:
            "Technology investment becomes measurable business performance.",
          metrics: [
            { value: "Always-on", label: "Visibility Into Growth, Cost, And Performance" },
            { value: "Board-ready", label: "Enterprise Intelligence" },
          ],
          imageSrc: industryEnterpriseValueOutcomeImage,
          imageAlt: "Enterprise value leaders can see",
        },
      ],
    },
    businessCase: {
      kicker: "BUSINESS CASE",
      title: "From fragmented operations to AI-powered enterprise value.",
      description:
        "Traditional transformation optimizes functions. AI-native enterprises continuously optimize entire value chains.",
      items: [
        {
          id: "industry-bc-1",
          category: "AI-DRIVEN VALUE REALIZATION",
          value: "1.5x",
          description:
            "Faster value realization across customer and operational value chains",
          metrics: [
            { label: "Revenue cycle", value: "Weeks  20-40% faster" },
            { label: "Conversion rates", value: "Baseline  +5-15%" },
            { label: "Revenue realization", value: "Fragmented  End-to-end optimized" },
          ],
        },
        {
          id: "industry-bc-2",
          category: "AI-POWERED OPERATIONAL EFFICIENCY",
          value: "20-40%",
          description:
            "Reduction in operational cost across enterprise workflows",
          metrics: [
            { label: "Manual effort", value: "50-70%  <30%" },
            { label: "Cycle times", value: "Days-weeks  20-40% faster" },
            { label: "Execution handling", value: "Reactive  Predictive" },
          ],
        },
        {
          id: "industry-bc-3",
          category: "AI-DRIVEN STRATEGIC VALUE",
          value: "Compounding",
          description:
            "Continuous reinvention creates structural enterprise advantage over time",
          metrics: [
            { label: "Transformation timeline", value: "Multi-year  18-24 months" },
            { label: "Workforce productivity", value: "Headcount-bound  AI-augmented" },
            { label: "ROI visibility", value: "Periodic  Always-on" },
          ],
        },
      ],
    },
    nextStep: {
      kicker: "HOW WE START",
      title: "Step into AI-native enterprise operations.",
      description:
        "The enterprises that operationalize AI-native value chains fastest will build structural advantages in growth, efficiency, and resilience.",
      cards: [
        {
          id: "industry-next-1",
          badge: "3-4 weeks",
          title: "Discover",
          description:
            "Define AI-native transformation ambition, prioritize enterprise use cases, assess readiness, and establish the activation roadmap.",
          number: "01",
        },
        {
          id: "industry-next-2",
          badge: "8-12 weeks",
          title: "Activate",
          description:
            "Deploy Reinvention.AI across enterprise workflows and activate AI-driven execution and decisioning.",
          number: "02",
          isActive: true,
        },
        {
          id: "industry-next-3",
          badge: "Ongoing",
          title: "Scale",
          description:
            "Expand AI orchestration across customer, operations, supply chain, and finance value chains with continuously improving enterprise execution.",
          number: "03",
        },
      ],
    },
  };
};

export default useIndustryEnterprisePageData;