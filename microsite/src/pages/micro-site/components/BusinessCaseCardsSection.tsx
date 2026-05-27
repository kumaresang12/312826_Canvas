import React from "react";
import type { BusinessCaseCardItem } from "../useBusinessCase";

interface BusinessCaseCardsSectionProps {
  items: BusinessCaseCardItem[];
  className?: string;
}

const BusinessCaseCardsSection: React.FC<BusinessCaseCardsSectionProps> = ({ items, className }) => {
  return (
    <div className={["bc-cards-grid", className].filter(Boolean).join(" ")}>
      {items.map((card) => (
        <article className="bc-card" key={card.id}>
          <p className="bc-card-category">{card.category}</p>

          <div className="bc-card-value-wrap" aria-hidden="true">
            <span className="bc-card-value-shadow">{card.value}</span>
            <span className="bc-card-value">{card.value}</span>
          </div>

          <p className="bc-card-description">{card.description}</p>

          <ul className="bc-card-metrics">
            {card.metrics.map((metric) => (
              <li className="bc-card-metric" key={`${card.id}-${metric.label}`}>
                <span className="bc-card-metric-label">{metric.label}</span>
                <span className="bc-card-metric-value">{metric.value}</span>
              </li>
            ))}
          </ul>
        </article>
      ))}
    </div>
  );
};

export default BusinessCaseCardsSection;
