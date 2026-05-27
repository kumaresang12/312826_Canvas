import type { ExplorePageData } from "./explorePageData.types";
import cybersecurityBanner from "./assert/cybersecurity_banner.png";
import settingsIcon from "./assert/settings-01.svg";
import checkCircleIcon from "./assert/check-circle-broken.svg";
import cyberIcon from "./assert/cyber.svg";
import globeIcon from "./assert/globe.svg";
import cyberMachineSpeedOutcomeImage from "./assert/outcome-cyber-machine-speed.png";
import cyberOperationsScaleOutcomeImage from "./assert/outcome-cyber-operations-scale.png";
import cyberIdentityTrustOutcomeImage from "./assert/outcome-cyber-identity-trust.png";
import cyberVisibilityOutcomeImage from "./assert/outcome-cyber-visibility.png";
import {
  cybersecurityExploreBackgroundImageSrc,
  sharedExploreDownArrowImageSrc,
  sharedExploreEngageImageSrc,
} from "./explorePageData.shared";

const useCybersecurityPageData = (): ExplorePageData => {
  return {
    backgroundImageSrc: cybersecurityExploreBackgroundImageSrc,
    downArrowImageSrc: sharedExploreDownArrowImageSrc,
    ctaLabel: "Start Reinventing",
    agenticStats: [
      {
        value: "180%",
        description: "increase in vulnerability-driven attacks YoY",
      },
      {
        value: "~70%",
        description: "of breaches involve the human element",
      },
      {
        value: "<60 secs",
        description: "time for users to fall for phishing attacks",
      },
    ],
    hero: {
      kicker: "REINVENTION.AI | CYBERSECURITY",
      title: "From reactive security",
      subtitle: "to agentic cyber resilience.",
      description:
        "Reinventing cybersecurity through human-AI collaboration across identity, cloud, data, and security operations - enabling enterprises to defend at machine speed against AI-driven threats.",
      bannerSrc: cybersecurityBanner,
      bannerAlt: "",
    },
    agentic: {
      kicker: "THE AGENTIC AI SHIFT",
      title: "Cybersecurity is no longer protecting",
      subtitle: "against AI. It is defending with AI.",
      description:
        "Attackers are now operating with autonomous AI agents. Security can no longer rely on human-scale detection and response. Enterprises must evolve from reactive security operations to continuous, AI-native cyber resilience.",
    },
    rebuild: {
      kicker: "REINVENTION.AI FOR CYBERSECURITY",
      title: "Not a layer added to cybersecurity. The intelligence",
      subtitle: "system that continuously defends it.",
      description:
        "AI agents operate across SecOps, identity, cloud, data, and application security - transforming cybersecurity into a living, adaptive, continuously learning resilience system.",
    },
    rebuildModel: {
      wordPrefix: "Co-",
      wordGradient: "Execute",
      title: "Move from alerts to autonomous response",
      description:
        "AI orchestrates detection, triage, investigation, and remediation across security systems in real time.",
    },
    offerings: {
      kicker: "CYBERSECURITY OFFERINGS",
      title: "Five ways we reinvent cybersecurity.",
      description:
        "Each offering transforms a critical cybersecurity domain into an AI-native operational capability - faster, autonomous, measurable, and continuously improving.",
      cards: [
        {
          id: "cyber-offer-1",
          title: "Autonomous Security Operations Center (SOC) Transformation",
          description:
            "AI agents orchestrate threat detection, triage, and response across SIEM, EDR, and XDR environments.",
          iconSrc: settingsIcon,
        },
        {
          id: "cyber-offer-2",
          title: "AI-Powered Threat & Vulnerability Management",
          description:
            "AI identifies vulnerabilities, prioritizes remediation, and reduces exposure across enterprise attack surfaces.",
          iconSrc: checkCircleIcon,
        },
        {
          id: "cyber-offer-3",
          title: "Identity & Zero Trust Transformation",
          description:
            "Continuous identity verification and dynamic access control across humans, systems, and AI agents.",
          iconSrc: cyberIcon,
        },
        {
          id: "cyber-offer-4",
          title: "Cloud & Data Security with AI",
          description:
            "AI continuously monitors cloud configurations, data access, and compliance risk in real time.",
          iconSrc: globeIcon,
        },
      ],
    },
    engage: {
      kicker: "HOW WE ENGAGE AND OPERATE",
      title: "From first AI agent to AI-native cyber resilience.",
      description:
        "Reinvention.AI accelerates every stage - from your first autonomous security use case to fully AI-native cybersecurity operations.",
      cardTitle: "Scale Across Functions",
      cardImageSrc: sharedExploreEngageImageSrc,
      cardImageAlt: "Reinvention AI cybersecurity experience",
      bulletItems: [
        "Roll out across SOC, identity, cloud, and data",
        "Connect agents to enterprise systems",
        "Build reusable security patterns",
      ],
    },
    outcomes: {
      kicker: "OUTCOMES",
      title: "Four outcomes that define AI-native cybersecurity.",
      description:
        "This is what next-generation cybersecurity looks like: autonomous, adaptive, continuously improving resilience at enterprise scale.",
      cards: [
        {
          id: "cyber-outcome-1",
          number: "01",
          title: "Cyber resilience at machine speed",
          description:
            "Your defenses operate faster than attackers - continuously, autonomously, and at machine speed.",
          metrics: [
            { value: "2-4x", label: "Faster Threat Detection And Response" },
            { value: "Minutes", label: "Instead Of Hours For Containment" },
          ],
          imageSrc: cyberMachineSpeedOutcomeImage,
          imageAlt: "Cyber resilience at machine speed",
        },
        {
          id: "cyber-outcome-2",
          number: "02",
          title: "Security operations that scale efficiently",
          description:
            "AI agents reduce alert fatigue, automate triage, and enable analysts to focus on high-value threats.",
          metrics: [
            { value: "50-70%", label: "Reduction In Manual Triage Effort" },
            { value: "30-50%", label: "Operational Efficiency Improvement" },
          ],
          imageSrc: cyberOperationsScaleOutcomeImage,
          imageAlt: "Security operations that scale efficiently",
        },
        {
          id: "cyber-outcome-3",
          number: "03",
          title: "Identity-driven enterprise trust",
          description:
            "Continuous verification across users, systems, workloads, and AI agents - everywhere.",
          metrics: [
            { value: "Continuous", label: "Authentication Across The Enterprise" },
            { value: "Zero Trust", label: "Enforcement Across All Environments" },
          ],
          imageSrc: cyberIdentityTrustOutcomeImage,
          imageAlt: "Identity-driven enterprise trust",
        },
        {
          id: "cyber-outcome-4",
          number: "04",
          title: "Real-time cyber visibility leaders can act on",
          description:
            "Always-on intelligence transforms cybersecurity from operational reporting to strategic business visibility.",
          metrics: [
            { value: "Always-on", label: "Risk Posture Monitoring" },
            { value: "Board-ready", label: "Cyber Resilience Reporting From Day One" },
          ],
          imageSrc: cyberVisibilityOutcomeImage,
          imageAlt: "Real-time cyber visibility",
        },
      ],
    },
    businessCase: {
      kicker: "BUSINESS CASE",
      title: "From cybersecurity spend to enterprise resilience.",
      description:
        "Traditional cybersecurity creates reactive protection. Reinvention.AI creates adaptive, continuously improving cyber resilience.",
      items: [
        {
          id: "cyber-bc-1",
          category: "CYBER RESILIENCE VELOCITY",
          value: "2-4x",
          description:
            "Faster threat detection, response, and containment across the enterprise",
          metrics: [
            { label: "Threat detection", value: "Days  Minutes" },
            { label: "Incident response", value: "Hours  Seconds" },
            { label: "Threat containment", value: "Manual  Automated" },
          ],
        },
        {
          id: "cyber-bc-2",
          category: "OPERATIONAL EFFICIENCY",
          value: "30-50%",
          description:
            "Reduction in manual security operations effort across SecOps",
          metrics: [
            { label: "Alert triage", value: "Manual-heavy  Automated" },
            { label: "Incident handling", value: "Reactive  AI-assisted" },
            { label: "Analyst productivity", value: "Constrained  Improved" },
          ],
        },
        {
          id: "cyber-bc-3",
          category: "STRATEGIC ADVANTAGE",
          value: "Real-time",
          description:
            "Cybersecurity becomes a real-time enterprise trust & resilience capability",
          metrics: [
            { label: "Risk visibility", value: "Fragmented  End-to-end" },
            { label: "Decision support", value: "Periodic  Continuous" },
            { label: "Leadership insight", value: "Delayed  Board-ready" },
          ],
        },
      ],
    },
    nextStep: {
      kicker: "HOW WE START",
      title: "Step into AI-native cybersecurity.",
      description:
        "The enterprises that operationalize AI-native cyber resilience fastest will build structural advantages in trust, resilience, and operational performance.",
      cards: [
        {
          id: "cyber-next-1",
          badge: "3-4 weeks",
          title: "Discover",
          description:
            "Frame cyber resilience ambition, identify priority use cases, assess readiness, and define the activation business case.",
          number: "01",
        },
        {
          id: "cyber-next-2",
          badge: "8-12 weeks",
          title: "Activate",
          description:
            "Deploy Reinvention.AI across priority cybersecurity workflows and activate real-time cyber control towers.",
          number: "02",
          isActive: true,
        },
        {
          id: "cyber-next-3",
          badge: "Ongoing",
          title: "Scale",
          description:
            "Expand across identity, cloud, data, and SecOps with continuously improving AI-native resilience operations.",
          number: "03",
        },
      ],
    },
  };
};

export default useCybersecurityPageData;