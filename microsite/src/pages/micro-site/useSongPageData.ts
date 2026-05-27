import type { ExplorePageData } from "./explorePageData.types";
import songBanner from "./assert/song_banner.png";
import settingsIcon from "./assert/settings-01.svg";
import agentIcon from "./assert/agent_icon.svg";
import coinsIcon from "./assert/coins-03.svg";
import strategyIcon from "./assert/strategy.svg";
import songGrowthCompoundingOutcomeImage from "./assert/outcome-song-growth-compounding.png";
import songEnterpriseEngagementOutcomeImage from "./assert/outcome-song-enterprise-engagement.png";
import songPersonalizationScaleOutcomeImage from "./assert/outcome-song-personalization-scale.png";
import songConnectedExperiencesOutcomeImage from "./assert/outcome-song-connected-experiences.png";
import {
  songExploreBackgroundImageSrc,
  sharedExploreBulletItems,
  sharedExploreDownArrowImageSrc,
  sharedExploreEngageImageSrc,
} from "./explorePageData.shared";

const useSongPageData = (): ExplorePageData => {
  return {
    backgroundImageSrc: songExploreBackgroundImageSrc,
    downArrowImageSrc: sharedExploreDownArrowImageSrc,
    ctaLabel: "Start Reinventing",
    agenticStats: [
      {
        value: "80%",
        description:
          "of customer issues expected to be resolved without human intervention by 2029.",
      },
      {
        value: "85%",
        description:
          "of customer service leaders plan to explore or pilot generative AI in CX.",
      },
      {
        value: "51%",
        description:
          "of customers are willing to use AI assistants for service interactions.",
      },
    ],
    hero: {
      kicker: "REINVENTION.AI | SONG",
      title: "From customer journeys",
      subtitle: "to AI-native customer growth.",
      description:
        "Reinventing customer growth through human-AI collaboration across marketing, sales, commerce, service, and digital experience - enabling enterprises to deliver personalized, real-time engagement at scale.",
      bannerSrc: songBanner,
      bannerAlt: "",
    },
    agentic: {
      kicker: "THE AGENTIC AI SHIFT",
      title: "AI is no longer optimizing campaigns. It",
      subtitle: "is becoming the growth engine of the enterprise.",
      description:
        "AI is fundamentally changing how brands acquire, engage, retain, and grow customers - shifting enterprises from campaign-led engagement to AI-orchestrated customer growth systems.",
    },
    rebuild: {
      kicker: "REINVENTION.AI FOR CUSTOMER GROWTH & EXPERIENCE",
      title: "Not AI layered into marketing. AI becoming",
      subtitle: "the intelligence system for customer growth.",
      description:
        "AI agents operate across marketing, sales, service, commerce, and experience workflows - transforming fragmented customer engagement into continuously learning, autonomous growth systems.",
    },
    rebuildModel: {
      wordPrefix: "Co-",
      wordGradient: "Execute",
      title: "AI transforms engagement into autonomous orchestration",
      description:
        "AI orchestrates campaigns, commerce, sales, and service interactions across the full customer lifecycle.",
    },
    offerings: {
      kicker: "AI-NATIVE CUSTOMER GROWTH OFFERINGS",
      title: "Five ways AI is reinventing customer growth.",
      description:
        "Each offering transforms a core customer engagement workstream into an AI-native operational capability - autonomous, connected, measurable, and continuously improving.",
      cards: [
        {
          id: "song-offer-1",
          title: "AI-Powered Acquire-to-Retain Transformation",
          description:
            "AI orchestrates acquisition, conversion, retention, and loyalty journeys continuously across channels.",
          iconSrc: settingsIcon,
        },
        {
          id: "song-offer-2",
          title: "AI-Driven Marketing & Personalization",
          description:
            "AI optimizes campaigns, targeting, content, and customer engagement in real time.",
          iconSrc: agentIcon,
        },
        {
          id: "song-offer-3",
          title: "AI-Native Customer Data & Intelligence Platform",
          description:
            "AI connects CRM, CDP, commerce, and service data to create a real-time customer intelligence layer.",
          iconSrc: coinsIcon,
        },
        {
          id: "song-offer-4",
          title: "AI-Driven Engagement Experience Optimization",
          description:
            "AI detects churn risks, friction points, and engagement gaps to improve customer experiences proactively.",
          iconSrc: strategyIcon,
        },
      ],
    },
    engage: {
      kicker: "HOW WE ENGAGE AND OPERATE",
      title: "From first AI agent to AI-native customer growth.",
      description:
        "Reinvention.AI accelerates every stage - from your first AI-powered customer journey to fully autonomous customer engagement operations.",
      cardTitle: "Scale Across Functions",
      cardImageSrc: sharedExploreEngageImageSrc,
      cardImageAlt: "Reinvention AI song experience",
      bulletItems: [
        "Roll out AI across marketing, sales, commerce, and service",
        "Connect AI agents to enterprise systems",
        "Build reusable AI growth patterns",
      ],
    },
    outcomes: {
      kicker: "OUTCOMES",
      title: "Four outcomes that define AI-native customer growth.",
      description:
        "This is what AI-native customer experience looks like: autonomous, continuously optimizing, insight-led engagement at enterprise scale.",
      cards: [
        {
          id: "song-outcome-1",
          number: "01",
          title: "AI-powered customer growth that compounds",
          description:
            "Customer growth evolves from campaign execution to continuous optimization.",
          metrics: [
            { value: "20-40%", label: "Potential Increase In Conversion" },
            { value: "Faster", label: "Real-Time Response To Customer Behavior" },
          ],
          imageSrc: songGrowthCompoundingOutcomeImage,
          imageAlt: "Customer growth that compounds",
        },
        {
          id: "song-outcome-2",
          number: "02",
          title: "AI-driven engagement at enterprise scale",
          description:
            "Customer interactions become predictive, adaptive, and continuously optimized.",
          metrics: [
            { value: "Real-time", label: "Journey Orchestration Across Channels" },
            { value: "AI-driven", label: "Personalization At Every Touchpoint" },
          ],
          imageSrc: songEnterpriseEngagementOutcomeImage,
          imageAlt: "AI-driven engagement at enterprise scale",
        },
        {
          id: "song-outcome-3",
          number: "03",
          title: "AI-native personalization that scales efficiently",
          description:
            "Experiences shift from fragmented interactions to connected customer journeys.",
          metrics: [
            { value: "Reduced", label: "Manual Campaign Coordination" },
            { value: "Faster", label: "Launch Of Offers, Campaigns, And Experiences" },
          ],
          imageSrc: songPersonalizationScaleOutcomeImage,
          imageAlt: "AI-native personalization that scales efficiently",
        },
        {
          id: "song-outcome-4",
          number: "04",
          title: "AI creates resilient, connected customer experiences",
          description:
            "Organizations move from siloed touchpoints to end-to-end customer intelligence.",
          metrics: [
            { value: "Early detection", label: "Of Churn Risks And Drop-Offs" },
            { value: "Unified visibility", label: "Across Marketing, Sales, And Service" },
          ],
          imageSrc: songConnectedExperiencesOutcomeImage,
          imageAlt: "Resilient connected customer experiences",
        },
      ],
    },
    businessCase: {
      kicker: "BUSINESS CASE",
      title: "From campaign execution to AI-powered customer growth.",
      description:
        "Traditional marketing optimizes channels. AI-native customer growth continuously optimizes the entire customer lifecycle.",
      items: [
        {
          id: "song-bc-1",
          category: "CUSTOMER GROWTH VELOCITY",
          value: "1.2-1.5x",
          description:
            "Faster campaign execution, personalization, and decision-making across channels",
          metrics: [
            { label: "Campaign execution", value: "Periodic  Continuous" },
            { label: "Response to customer behavior", value: "Days  Real-time" },
            { label: "Journey optimization", value: "Static  Dynamic" },
          ],
        },
        {
          id: "song-bc-2",
          category: "AI-POWERED OPERATIONAL EFFICIENCY",
          value: "15-30%",
          description:
            "Reduction in manual effort across marketing and customer operations",
          metrics: [
            { label: "Campaign execution", value: "Manual-heavy  Automated" },
            { label: "Optimization", value: "Reactive  Continuous" },
            { label: "Data preparation", value: "High effort  Reduced 30-50%" },
          ],
        },
        {
          id: "song-bc-3",
          category: "AI-DRIVEN STRATEGIC VALUE",
          value: "Orchestration",
          description:
            "Customer growth becomes a continuously orchestrated enterprise capability",
          metrics: [
            { label: "Growth model", value: "Campaign-led  Journey orchestration" },
            { label: "Decisioning", value: "Periodic  Continuous" },
            { label: "Visibility", value: "Fragmented  End-to-end" },
          ],
        },
      ],
    },
    nextStep: {
      kicker: "HOW WE START",
      title: "Step into AI-native customer growth.",
      description:
        "The organizations that operationalize AI-native customer engagement fastest will build structural advantages in acquisition, retention, experience, and lifetime value.",
      cards: [
        {
          id: "song-next-1",
          badge: "3-4 weeks",
          title: "Discover",
          description:
            "Define customer growth ambition, prioritize AI use cases, assess CRM and data readiness, and create the activation roadmap.",
          number: "01",
        },
        {
          id: "song-next-2",
          badge: "8-12 weeks",
          title: "Activate",
          description:
            "Deploy Reinvention.AI across customer journeys and activate AI-driven orchestration and personalization.",
          number: "02",
          isActive: true,
        },
        {
          id: "song-next-3",
          badge: "Ongoing",
          title: "Scale",
          description:
            "Expand AI across channels, customer segments, and lifecycle journeys with continuously improving autonomous engagement.",
          number: "03",
        },
      ],
    },
  };
};

export default useSongPageData;