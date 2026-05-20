import React from "react";
import { Link } from "react-router-dom";
import { ROUTE_PATHS } from "../../../router/routes";
import cpuChipIcon from "../assert/cpu-chip-01.svg";
import cyberIcon from "../assert/cyber.svg";
import coinsIcon from "../assert/coins-03.svg";
import globeIcon from "../assert/globe.svg";

const DomainCardsSection: React.FC = () => {
  return (
    <section className="microsite-domains-section">
      <div className="container mx-auto px-6">
        <div className="microsite-domains-grid">
          <div className="microsite-domain-card">
            <div className="microsite-domain-card-inner">
              <div className="microsite-domain-icon" aria-hidden="true">
                <img src={cpuChipIcon} alt="" loading="lazy" />
              </div>
              <h3 className="microsite-domain-title">Digital Core</h3>
              <p className="microsite-domain-description">
                AI-native ERP, cloud, data and platform transformation.
              </p>
              <Link to={ROUTE_PATHS.EXPLORE_DIGITAL_CORE} className="microsite-domain-explore">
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
            </div>
          </div>

          <div className="microsite-domain-card">
            <div className="microsite-domain-card-inner">
              <div className="microsite-domain-icon" aria-hidden="true">
                <img src={cyberIcon} alt="" loading="lazy" />
              </div>
              <h3 className="microsite-domain-title">Cybersecurity</h3>
              <p className="microsite-domain-description">
                Zero-trust governance and non-human identity for agentic AI.
              </p>
              <Link to={ROUTE_PATHS.EXPLORE_CYBERSECURITY} className="microsite-domain-explore">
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
            </div>
          </div>

          <div className="microsite-domain-card">
            <div className="microsite-domain-card-inner">
              <div className="microsite-domain-icon" aria-hidden="true">
                <img src={coinsIcon} alt="" loading="lazy" />
              </div>
              <h3 className="microsite-domain-title">Finance</h3>
              <p className="microsite-domain-description">
                Autonomous finance operations & real-time decision intelligence.
              </p>
              <Link to={ROUTE_PATHS.EXPLORE_FINANCE} className="microsite-domain-explore">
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
            </div>
          </div>

          <div className="microsite-domain-card">
            <div className="microsite-domain-card-inner">
              <div className="microsite-domain-icon" aria-hidden="true">
                <img src={globeIcon} alt="" loading="lazy" />
              </div>
              <h3 className="microsite-domain-title">Industry & Enterprise</h3>
              <p className="microsite-domain-description">
                Domain-specific agents, ontologies, enterprise workflows.
              </p>
              <Link to={ROUTE_PATHS.EXPLORE_INDUSTRY_ENTERPRISE} className="microsite-domain-explore">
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
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default DomainCardsSection;