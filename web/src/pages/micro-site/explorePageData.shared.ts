import type { DomainCardItem } from "./components/DomainCardsSection";
import type { CapabilityRailItem } from "./components/CapabilityCardsRail";
import type { OutcomeCardItem } from "./components/OutcomeCardsSection";
import type { Capability } from "./useCapabilities";
import type { HowWeStartStepItem } from "./useHowWeStart";
import cpuChipIcon from "./assert/cpu-chip-01.svg";
import cyberIcon from "./assert/cyber.svg";
import coinsIcon from "./assert/coins-03.svg";
import globeIcon from "./assert/globe.svg";
import downArrowImage from "./assert/down_arrow.png";
import bgExploreDigitalCore from "./assert/BG_Explore_DigitalCore.svg";
import bgExploreCybersecurity from "./assert/BG_Explore_Cybersecurity.svg";
import bgExploreFinance from "./assert/BG_Explore_Finance.svg";
import bgExploreIndustryEnterprise from "./assert/BG_Explore_IndustryAndEnterprise.svg";
import bgExploreSupplyChainEngineering from "./assert/BG_Explore_SupplyChainAndEngineering.svg";
import bgExploreSong from "./assert/BG_Explore_Song.svg";
import bgWhyReinvention from "./assert/BG_WhyReinvention.svg";
import bgLearn from "./assert/BG_Learn.svg";
import bgConnect from "./assert/BG_Connect.svg";
import homePage2Image from "./assert/home_page_2.png";
import outcomeVelocityLeaderImage from "./assert/outcome-velocity-leader.png";
import outcomeModernizationWalkthroughImage from "./assert/outcome-modernization-walkthrough.png";
import outcomeOperationalCollaborationImage from "./assert/outcome-operational-collaboration.png";
import outcomeBoardVisibilityImage from "./assert/outcome-board-visibility.png";

const offeringIcons: Record<Capability["key"], string> = {
  bulb: cpuChipIcon,
  agent: cyberIcon,
  grid: coinsIcon,
  gear: globeIcon,
};

export const sharedExploreBackgroundImageSrc = bgExploreDigitalCore;
export const digitalCoreExploreBackgroundImageSrc = bgExploreDigitalCore;
export const cybersecurityExploreBackgroundImageSrc = bgExploreCybersecurity;
export const financeExploreBackgroundImageSrc = bgExploreFinance;
export const industryEnterpriseExploreBackgroundImageSrc = bgExploreIndustryEnterprise;
export const supplyChainEngineeringExploreBackgroundImageSrc =
  bgExploreSupplyChainEngineering;
export const songExploreBackgroundImageSrc = bgExploreSong;
export const whyReinventionBackgroundImageSrc = bgWhyReinvention;
export const learnBackgroundImageSrc = bgLearn;
export const connectBackgroundImageSrc = bgConnect;
export const sharedExploreDownArrowImageSrc = downArrowImage;
export const sharedExploreEngageImageSrc = homePage2Image;
export const sharedOutcomeVelocityLeaderImageSrc = outcomeVelocityLeaderImage;
export const sharedOutcomeModernizationWalkthroughImageSrc = outcomeModernizationWalkthroughImage;
export const sharedOutcomeOperationalCollaborationImageSrc = outcomeOperationalCollaborationImage;
export const sharedOutcomeBoardVisibilityImageSrc = outcomeBoardVisibilityImage;
export const sharedExploreBulletItems = [
  "Roll out across priority functions",
  "Connect agents to enterprise systems",
  "Build reusable agent patterns",
];

export const mapOfferingsToDomainCards = (
  capabilities: Capability[],
): DomainCardItem[] => {
  return capabilities.map((item) => ({
    id: item.id,
    title: item.title,
    description: item.description,
    iconSrc: offeringIcons[item.key],
  }));
};

export const mapHowWeStartToRailCards = (
  items: HowWeStartStepItem[],
): CapabilityRailItem[] => {
  return items.map((item, index) => ({
    id: item.id,
    title: item.title,
    description: item.description,
    badge: item.duration,
    isActive: item.highlighted,
    number: item.watermark ?? String(index + 1).padStart(2, "0"),
  }));
};

export const sharedOutcomeCards: OutcomeCardItem[] = [
  {
    id: "outcome-1",
    number: "01",
    title: "Technology velocity that compounds",
    description:
      "Your teams ship faster every quarter - structurally, not occasionally.",
    metrics: [
      { value: "2-5x", label: "Engineering Throughput" },
      { value: "10x", label: "Deployment Frequency" },
    ],
    imageSrc: outcomeOperationalCollaborationImage,
    imageAlt: "Technology velocity",
  },
  {
    id: "outcome-2",
    number: "02",
    title: "Modernization at business speed",
    description:
      "Legacy no longer controls your ambition or slows your client promise.",
    metrics: [
      { value: "5-7 yrs -> 18-24 months", label: "Migration Time Reduction" },
      { value: "40-60%", label: "Migration Cost Reduction" },
    ],
    imageSrc: outcomeModernizationWalkthroughImage,
    imageAlt: "Modernization at speed",
  },
  {
    id: "outcome-3",
    number: "03",
    title: "Operations that run themselves",
    description:
      "Your engineers evolve the platform. Agents monitor, triage and resolve 24/7.",
    metrics: [
      { value: "70%+", label: "MTTR Reduction" },
      { value: "68%", label: "Fewer P1 Incidents" },
    ],
    imageSrc: outcomeBoardVisibilityImage,
    imageAlt: "Operations automation",
  },
  {
    id: "outcome-4",
    number: "04",
    title: "Technology value the board can see",
    description: "Real-time line of sight from IT spend to business outcome.",
    metrics: [
      { value: "Always-on ROI", label: "Dashboard" },
      { value: "Board-ready", label: "Reporting From Week One" },
    ],
    imageSrc: outcomeVelocityLeaderImage,
    imageAlt: "Technology value visibility",
  },
];