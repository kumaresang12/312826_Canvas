import type { ExplorePageData } from "./explorePageData.types";
import supplyChainBanner from "./assert/supply_chain_banner.png";
import lineDesignIcon from "./assert/line_design.svg";
import compassIcon from "./assert/compass_1.svg";
import coinsIcon from "./assert/coins-03.svg";
import checkCircleIcon from "./assert/check-circle-broken.svg";
import supplyVelocityOutcomeImage from "./assert/outcome-supply-velocity.png";
import supplyResilienceOutcomeImage from "./assert/outcome-supply-resilience.png";
import supplyEngineeringSpeedOutcomeImage from "./assert/outcome-supply-engineering-speed.png";
import supplyEndToEndVisibilityOutcomeImage from "./assert/outcome-supply-end-to-end-visibility.png";
import {
  supplyChainEngineeringExploreBackgroundImageSrc,
  sharedExploreBulletItems,
  sharedExploreDownArrowImageSrc,
  sharedExploreEngageImageSrc,
} from "./explorePageData.shared";

const useSupplyChainEngineeringPageData = (): ExplorePageData => {
  return {
    backgroundImageSrc: supplyChainEngineeringExploreBackgroundImageSrc,
    downArrowImageSrc: sharedExploreDownArrowImageSrc,
    ctaLabel: "Start Reinventing",
    agenticStats: [
      {
        value: "60%",
        description:
          "of supply chain disruptions could be resolved autonomously using AI by 2031.",
      },
      {
        value: "50%",
        description:
          "of supply chain disruptions can be prevented through AI-driven monitoring by 2028.",
      },
      {
        value: "7%",
        description:
          "of organizations can execute supply chain decisions in real time today.",
      },
    ],
    hero: {
      kicker: "REINVENTION.AI | SUPPLY CHAIN & ENGINEERING",
      title: "From connected supply chains",
      subtitle: "to autonomous operations.",
      description:
        "AI is no longer a visibility layer. It is a structural shift in how products are designed, how supply chains operate, and how enterprises deliver resilience, speed and innovation at scale.",
      bannerSrc: supplyChainBanner,
      bannerAlt: "",
    },
    agentic: {
      kicker: "THE AGENTIC AI SHIFT",
      title: "Supply chain and engineering are becoming the",
      subtitle: "enterprise control tower.",
      description:
        "Operations are shifting from reactive disruption management to autonomous, AI-driven response. Leaders who industrialize agentic AI across planning, engineering, manufacturing and logistics will build structural advantages the rest of the market cannot easily catch.",
    },
    rebuild: {
      kicker: "REINVENTION.AI FOR SUPPLY CHAIN & ENGINEERING",
      title: "Not another planning tool. The system that runs",
      subtitle: "the network.",
      description:
        "AI agents are deployed across demand, supply, production, engineering and logistics - turning a fragmented operation into a living, learning, self-orchestrating supply network.",
    },
    rebuildModel: {
      wordPrefix: "Co-",
      wordGradient: "Execute",
      title: "Plans that update with the world",
      description:
        "Static S&OP gives way to dynamic, signal-driven optimization across the network.",
    },
    offerings: {
      kicker: "SUPPLY CHAIN & ENGINEERING OFFERINGS",
      title: "Five ways we reinvent how products move and get made.",
      description:
        "Each offering turns a critical supply chain or engineering workstream into an agentic capability - faster, governed, measurable and continuously compounding.",
      cards: [
        {
          id: "sc-offer-1",
          title: "AI-Native Planning & Forecasting",
          description:
            "Continuous, signal-driven planning replaces periodic S&OP - forecast accuracy improves 20-40%.",
          iconSrc: lineDesignIcon,
        },
        {
          id: "sc-offer-2",
          title: "Autonomous Control Tower",
          description:
            "End-to-end visibility and orchestration that detects, decides and acts on disruptions in real time.",
          iconSrc: compassIcon,
        },
        {
          id: "sc-offer-3",
          title: "Digital Engineering & PLM",
          description:
            "AI accelerates design, simulation and product launch - connecting engineering directly to operations.",
          iconSrc: coinsIcon,
        },
        {
          id: "sc-offer-4",
          title: "Smart Manufacturing & Quality",
          description:
            "Agents predict bottlenecks, prevent defects and optimize the shop floor at machine speed.",
          iconSrc: checkCircleIcon,
        },
      ],
    },
    engage: {
      kicker: "HOW WE ENGAGE AND OPERATE",
      title: "From first agent to AI-native operations.",
      description:
        "Reinvention.AI accelerates every stage - from your first agentic use case to fully AI-native supply chain and engineering operations.",
      cardTitle: "Scale Across Functions",
      cardImageSrc: sharedExploreEngageImageSrc,
      cardImageAlt: "Reinvention AI operations experience",
      bulletItems: [
        "Roll out across planning, manufacturing, logistics",
        "Connect agents to ERP, PLM, MES and IoT",
        "Build reusable agent patterns",
      ],
    },
    outcomes: {
      kicker: "OUTCOMES",
      title: "Four outcomes that define an AI-native supply chain.",
      description:
        "This is what the future of supply chain and engineering actually looks like - not incremental gains, structural advantage.",
      cards: [
        {
          id: "supply-outcome-1",
          number: "01",
          title: "Supply chain velocity that compounds",
          description:
            "Plans, decisions and execution accelerate every cycle - structurally, not occasionally.",
          metrics: [
            { value: "20-40%", label: "Forecast Accuracy Uplift" },
            { value: "30-50%", label: "Manual Planning Effort Cut" },
          ],
          imageSrc: supplyVelocityOutcomeImage,
          imageAlt: "Supply chain velocity that compounds",
        },
        {
          id: "supply-outcome-2",
          number: "02",
          title: "Resilience by design",
          description:
            "Disruptions detected early and resolved autonomously - before they hit the P&L.",
          metrics: [
            { value: "50%", label: "Disruptions Preventable By 2028" },
            { value: "60%", label: "Resolved Autonomously By 2031" },
          ],
          imageSrc: supplyResilienceOutcomeImage,
          imageAlt: "Resilience by design",
        },
        {
          id: "supply-outcome-3",
          number: "03",
          title: "Engineering at business speed",
          description:
            "Faster innovation, smoother launches and tight feedback loops between design and operations.",
          metrics: [
            { value: "Faster", label: "Product Launch Cycles" },
            { value: "Connected", label: "Engineering To Operations" },
          ],
          imageSrc: supplyEngineeringSpeedOutcomeImage,
          imageAlt: "Engineering at business speed",
        },
        {
          id: "supply-outcome-4",
          number: "04",
          title: "End-to-end visibility you can act on",
          description:
            "Real-time line of sight from supplier to customer - with the agents to act on it.",
          metrics: [
            { value: "40%", label: "Operational Cost Reduction Target" },
            { value: "5-10%", label: "Warehousing Cost Reduction" },
          ],
          imageSrc: supplyEndToEndVisibilityOutcomeImage,
          imageAlt: "End-to-end visibility you can act on",
        },
      ],
    },
    businessCase: {
      kicker: "BUSINESS CASE",
      title: "From operational spend to strategic advantage.",
      description:
        "Traditional supply chain transformation creates temporary gains. Reinvention.AI creates permanent capability.",
      items: [
        {
          id: "supply-bc-1",
          category: "PLANNING & FORECAST ACCURACY",
          value: "20-40%",
          description: "Forecast accuracy uplift across the network",
          metrics: [
            { label: "Planning cycle", value: "Significantly reduced" },
            { label: "Manual effort", value: "~30-50%" },
            { label: "Plan stability", value: "Fewer last-minute changes" },
          ],
        },
        {
          id: "supply-bc-2",
          category: "OPERATIONAL EFFICIENCY",
          value: "40%",
          description: "Operational cost reduction target across operations",
          metrics: [
            { label: "Warehousing cost", value: "-5-10%" },
            { label: "Disruption response", value: "Hours-days  minutes" },
            { label: "Visibility", value: "Delayed  real-time" },
          ],
        },
        {
          id: "supply-bc-3",
          category: "STRATEGIC ADVANTAGE",
          value: "Permanent",
          description: "Structural advantage that compounds every cycle",
          metrics: [
            { label: "Disruptions", value: "Reactive  autonomous" },
            { label: "Engineering", value: "Connected to operations" },
            { label: "Operating model", value: "AI-native by design" },
          ],
        },
      ],
    },
    nextStep: {
      kicker: "HOW WE START",
      title: "Your path to the AI-native supply chain.",
      description:
        "The enterprises that operationalize AI-native value chains fastest will build structural advantages in growth, efficiency, and resilience.",
      cards: [
        {
          id: "supply-next-1",
          badge: "3-4 weeks",
          title: "Define ambition",
          description:
            "Map supply chain and engineering transformation ambition to value areas - by industry and strategic priority.",
          number: "01",
        },
        {
          id: "supply-next-2",
          badge: "90 days",
          title: "Activate first agents",
          description:
            "Deploy initial AI agents across priority use cases - planning, control tower, manufacturing, engineering.",
          number: "02",
          isActive: true,
        },
        {
          id: "supply-next-3",
          badge: "Continuous",
          title: "Scale & compound",
          description:
            "Industrialize agents across the network - compounding gains in cost, resilience and operational performance.",
          number: "03",
        },
      ],
    },
  };
};

export default useSupplyChainEngineeringPageData;