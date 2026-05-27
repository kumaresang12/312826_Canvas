import type { DomainCardItem } from "./components/DomainCardsSection";
import type { OutcomeCardItem } from "./components/OutcomeCardsSection";
import type { CapabilityRailItem } from "./components/CapabilityCardsRail";
import type { BusinessCaseCardItem } from "./useBusinessCase";

export interface ExploreStatCardItem {
  value: string;
  description: string;
}

export interface ExploreRebuildModelData {
  wordPrefix: string;
  wordGradient: string;
  title?: string;
  description: string;
}

export interface ExploreSectionData {
  kicker: string;
  title: string;
  subtitle?: string;
  description: string;
}

export interface ExploreHeroData extends ExploreSectionData {
  bannerSrc: string;
  bannerAlt: string;
}

export interface ExploreOfferingsData extends ExploreSectionData {
  cards: DomainCardItem[];
}

export interface ExploreEngageData extends ExploreSectionData {
  cardTitle: string;
  cardImageSrc: string;
  cardImageAlt: string;
  bulletItems: string[];
}

export interface ExploreOutcomesData extends ExploreSectionData {
  cards: OutcomeCardItem[];
}

export interface ExploreBusinessCaseData extends ExploreSectionData {
  items: BusinessCaseCardItem[];
}

export interface ExploreNextStepData extends ExploreSectionData {
  cards: CapabilityRailItem[];
}

export interface ExplorePageData {
  backgroundImageSrc: string;
  downArrowImageSrc: string;
  ctaLabel: string;
  agenticStats?: ExploreStatCardItem[];
  rebuildModel?: ExploreRebuildModelData;
  hero: ExploreHeroData;
  agentic: ExploreSectionData;
  rebuild: ExploreSectionData;
  offerings: ExploreOfferingsData;
  engage: ExploreEngageData;
  outcomes: ExploreOutcomesData;
  businessCase: ExploreBusinessCaseData;
  nextStep: ExploreNextStepData;
}