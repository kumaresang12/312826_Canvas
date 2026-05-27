import React from "react";
import type { HowWeStartStepItem } from "../useHowWeStart";

interface HowWeStartStepsSectionProps {
  items: HowWeStartStepItem[];
  className?: string;
}

const HowWeStartStepsSection: React.FC<HowWeStartStepsSectionProps> = ({
  items,
  className,
}) => {
  return (
    <div className={["digital-core-how-start-steps", className].filter(Boolean).join(" ")}>
      {items.map((step, index) => (
        <article
          key={step.id}
          className={[
            "digital-core-how-start-step-card",
            step.highlighted ? "is-highlighted" : "",
          ]
            .filter(Boolean)
            .join(" ")}
        >
          <p className="digital-core-how-start-step-chip">{step.duration}</p>
          <h3 className="digital-core-how-start-step-title">{step.title}</h3>
          <p className="digital-core-how-start-step-description">{step.description}</p>
          {step.highlighted ? (
            <span className="digital-core-how-start-step-watermark" aria-hidden="true">
              {step.watermark ?? String(index + 1).padStart(2, "0")}
            </span>
          ) : null}
        </article>
      ))}
    </div>
  );
};

export default HowWeStartStepsSection;
