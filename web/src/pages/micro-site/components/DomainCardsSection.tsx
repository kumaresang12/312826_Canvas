import React from "react";
import { Link } from "react-router-dom";
import { ROUTE_PATHS } from "../../../router/routes";
import cpuChipIcon from "../assert/cpu-chip-01.svg";
import cyberIcon from "../assert/cyber.svg";
import coinsIcon from "../assert/coins-03.svg";
import globeIcon from "../assert/globe.svg";
import settingsIcon from "../assert/settings-01.svg";
import agentIcon from "../assert/agent_icon.svg";

export interface DomainCardItem {
  id: string;
  title: string;
  description: string;
  iconSrc: string;
  href?: string;
}

interface DomainCardsSectionProps {
  className?: string;
  items?: DomainCardItem[];
  showExplore?: boolean;
}

const defaultItems: DomainCardItem[] = [
  {
    id: "digital-core",
    title: "Digital Core",
    description: "AI-native ERP, cloud, data and platform transformation.",
    iconSrc: cpuChipIcon,
    href: ROUTE_PATHS.EXPLORE_DIGITAL_CORE,
  },
  {
    id: "cybersecurity",
    title: "Cybersecurity",
    description: "Zero-trust governance and non-human identity for agentic AI.",
    iconSrc: cyberIcon,
    href: ROUTE_PATHS.EXPLORE_CYBERSECURITY,
  },
  {
    id: "finance",
    title: "Finance",
    description: "Autonomous finance operations & real-time decision intelligence.",
    iconSrc: coinsIcon,
    href: ROUTE_PATHS.EXPLORE_FINANCE,
  },
  {
    id: "industry-enterprise",
    title: "Industry & Enterprise",
    description: "Domain-specific agents, ontologies, enterprise workflows.",
    iconSrc: globeIcon,
    href: ROUTE_PATHS.EXPLORE_INDUSTRY_ENTERPRISE,
  },
  {
    id: "supply-chain",
    title: "Supply Chain & Engineering",
    description: "Intelligent supply chain and engineering operations at enterprise scale.",
    iconSrc: settingsIcon,
    href: ROUTE_PATHS.EXPLORE_SUPPLY_CHAIN,
  },
  {
    id: "song",
    title: "Song",
    description: "Human-centered creativity, design, and experience powered by agentic AI.",
    iconSrc: agentIcon,
    href: ROUTE_PATHS.EXPLORE_SONG,
  },
];

const DomainCardsSection: React.FC<DomainCardsSectionProps> = ({
  className,
  items = defaultItems,
  showExplore = true,
}) => {
  return (
    <section className={["microsite-domains-section", className].filter(Boolean).join(" ")}>
      <div className="container mx-auto px-6">
        <div className="microsite-domains-grid">
          {items.map((item) => (
            <div className="microsite-domain-card" key={item.id}>
              <div className="microsite-domain-card-inner">
                <div className="microsite-domain-icon" aria-hidden="true">
                  <img src={item.iconSrc} alt="" loading="lazy" />
                </div>
                <h3 className="microsite-domain-title">{item.title}</h3>
                <p className="microsite-domain-description">{item.description}</p>
                {showExplore && item.href ? (
                  <Link to={item.href} className="microsite-domain-explore">
                    <span>Explore</span>
                    <svg
                      className="microsite-domain-explore-arrow"
                      width="24"
                      height="24"
                      viewBox="0 0 24 24"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                      aria-hidden="true"
                    >
                      <path d="M3.5 12h15" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
                      <path d="M13 6l6 6-6 6" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </Link>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default DomainCardsSection;