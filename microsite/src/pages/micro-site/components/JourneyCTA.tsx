import React from "react";
import { Link } from "react-router-dom";
import { ROUTE_PATHS } from "../../../router/routes";
import lineDesign from "../assert/line_design.svg";

interface JourneyCTAProps {
  className?: string;
}

const JourneyCTA: React.FC<JourneyCTAProps> = ({ className }) => {
  return (
    <section className={["microsite-journey-section", className].filter(Boolean).join(" ")}>
      <img
        src={lineDesign}
        alt=""
        aria-hidden="true"
        className="microsite-journey-line-design"
      />
      <div className="container mx-auto px-6">
        <div className="microsite-journey-content">
          <div className="microsite-journey-copy">
            <p className="microsite-journey-kicker">START YOUR JOURNEY</p>
            <h2 className="microsite-journey-title">Let&apos;s Reinvent Together</h2>
          </div>
          <Link to={ROUTE_PATHS.CONNECT} className="microsite-journey-cta">
            <span>Connect With Us</span>
            <span className="microsite-journey-cta-arrow" aria-hidden="true">
              &rarr;
            </span>
          </Link>
        </div>
      </div>
    </section>
  );
};

export default JourneyCTA;