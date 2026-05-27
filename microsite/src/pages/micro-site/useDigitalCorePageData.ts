import type { ExplorePageData } from "./explorePageData.types";
import digitalCoreBanner from "./assert/digital-core_banner.png";
import useCapabilities from "./useCapabilities";
import useBusinessCase from "./useBusinessCase";
import useHowWeStart from "./useHowWeStart";
import {
  digitalCoreExploreBackgroundImageSrc,
  mapHowWeStartToRailCards,
  mapOfferingsToDomainCards,
  sharedExploreBulletItems,
  sharedExploreDownArrowImageSrc,
  sharedExploreEngageImageSrc,
  sharedOutcomeCards,
} from "./explorePageData.shared";

const useDigitalCorePageData = (): ExplorePageData => {
  const offeringsCapabilities = useCapabilities("offerings");
  const businessCaseItems = useBusinessCase();
  const howWeStartItems = useHowWeStart();

  return {
    backgroundImageSrc: digitalCoreExploreBackgroundImageSrc,
    downArrowImageSrc: sharedExploreDownArrowImageSrc,
    ctaLabel: "Start Reinventing",
    hero: {
      kicker: "REINVENTION.AI | DIGITAL CORE",
      title: "From Digital Core",
      subtitle: "to Agentic Core",
      description:
        "Reinventing the enterprise through human-AI collaboration that transforms technology, operations, and outcomes end to end.",
      bannerSrc: digitalCoreBanner,
      bannerAlt: "",
    },
    agentic: {
      kicker: "THE AGENTIC AI SHIFT",
      title: "AI is no longer helping your Digital Core.",
      subtitle: "It is becoming your Digital Core.",
      description:
        "What used to be tools are now agents. What used to be workflows are now autonomous systems. AI is no longer assistive. It is operational. Execution is shifting from humans performing tasks to humans leading agentic systems.",
    },
    rebuild: {
      kicker: "REINVENTION.AI FOR DIGITAL CORE",
      title: "Not a layer on top of your Digital Core.",
      subtitle: "The system that rebuilds it from within.",
      description:
        "AI agents are deployed across engineering, modernization, testing, platform operations and governance - turning the Digital Core into a living, learning, self-optimizing enterprise system.",
    },
    rebuildModel: {
      wordPrefix: "Co-",
      wordGradient: "Execute",
      title: "Move from effort to outcomes",
      description:
        "AI orchestrates deployment, quality and delivery across systems.",
    },
    offerings: {
      kicker: "DIGITAL CORE OFFERINGS",
      title: "Five ways we reinvent the Digital Core.",
      description:
        "Each offering turns a critical technology workstream into an agentic capability - faster, governed, measurable and continuously compounding.",
      cards: mapOfferingsToDomainCards(offeringsCapabilities),
    },
    engage: {
      kicker: "HOW WE ENGAGE AND OPERATE",
      title: "From first agent to AI-native enterprise.",
      description:
        "Reinvention.AI accelerates every stage - from your first agentic use case to fully AI-native enterprise operations.",
      cardTitle: "Scale Across Functions",
      cardImageSrc: sharedExploreEngageImageSrc,
      cardImageAlt: "Reinvention AI engagement experience",
      bulletItems: sharedExploreBulletItems,
    },
    outcomes: {
      kicker: "OUTCOMES",
      title: "Four outcomes that define an",
      subtitle: "AI-native Digital Core.",
      description:
        "This is what the future actually looks like: not incremental improvement - exponential performance.",
      cards: sharedOutcomeCards,
    },
    businessCase: {
      kicker: "BUSINESS CASE",
      title: "From Digital Core spend to business advantage.",
      description:
        "Traditional transformation creates temporary gains. Reinvention.AI creates permanent capability.",
      items: businessCaseItems,
    },
    nextStep: {
      kicker: "HOW WE START",
      title: "Step into Reinvention.",
      description:
        "The enterprises that become AI-native fastest will build advantages that compound for decades. The window to lead is open - but narrowing.",
      cards: mapHowWeStartToRailCards(howWeStartItems),
    },
  };
};

export default useDigitalCorePageData;