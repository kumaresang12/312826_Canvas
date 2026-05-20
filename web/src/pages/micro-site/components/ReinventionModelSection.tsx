import React from "react";

const ReinventionModelSection: React.FC = () => {
  return (
    <div className="container mx-auto px-6">
      <p className="microsite-model-kicker">THE REINVENTION.AI MODEL</p>
      <h2 className="microsite-model-title">
        Human + AI collaboration turn
        <br />
        reinvention into a continuous capability
      </h2>
      <div className="microsite-model-card-wrap">
        <div className="microsite-model-card">
          <h3 className="microsite-model-word">
            <span className="microsite-model-word-prefix">Co-</span>
            <span className="microsite-model-word-gradient">Execute</span>
          </h3>

          <div className="microsite-model-curves" aria-hidden="true">
            <span className="microsite-model-curve microsite-model-curve-gold"></span>
            <span className="microsite-model-curve microsite-model-curve-teal"></span>
          </div>

          <p className="microsite-model-description">
            AI agents orchestrate delivery across systems, tools and teams while humans govern decisions.
          </p>
        </div>

        <div className="microsite-model-dots" aria-hidden="true">
          <span></span>
          <span></span>
          <span className="is-active"></span>
          <span></span>
        </div>
      </div>
    </div>
  );
};

export default ReinventionModelSection;