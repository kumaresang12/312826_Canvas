import React from "react";

interface ReinventionModelData {
  wordPrefix: string;
  wordGradient: string;
  title?: string;
  description: string;
}

interface ReinventionModelSectionProps {
  model?: ReinventionModelData;
}

const defaultModel: ReinventionModelData = {
  wordPrefix: "Co-",
  wordGradient: "Execute",
  description:
    "AI agents orchestrate delivery across systems, tools and teams while humans govern decisions.",
};

const ReinventionModelSection: React.FC<ReinventionModelSectionProps> = ({ model }) => {
  const currentModel = model ?? defaultModel;

  return (
    <div className="container mx-auto px-6">
      <div className="microsite-model-card-wrap">
        <div className="microsite-model-card">
          <h3 className="microsite-model-word">
            <span className="microsite-model-word-prefix">{currentModel.wordPrefix}</span>
            <span className="microsite-model-word-gradient">{currentModel.wordGradient}</span>
          </h3>

          <div className="microsite-model-curves" aria-hidden="true">
            <span className="microsite-model-curve microsite-model-curve-gold"></span>
            <span className="microsite-model-curve microsite-model-curve-teal"></span>
          </div>

          <div className="microsite-model-copy">
            {currentModel.title ? (
              <h4 className="microsite-model-copy-title">{currentModel.title}</h4>
            ) : null}
            <p className="microsite-model-description">{currentModel.description}</p>
          </div>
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