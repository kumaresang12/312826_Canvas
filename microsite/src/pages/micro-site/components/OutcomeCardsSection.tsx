import React from "react";

export interface OutcomeMetric {
  value: string;
  label: string;
}

export interface OutcomeCardItem {
  id: string;
  number: string;
  title: string;
  description: string;
  metrics: OutcomeMetric[];
  imageSrc: string;
  imageAlt: string;
}

interface OutcomeCardsSectionProps {
  items: OutcomeCardItem[];
  className?: string;
}

const OutcomeCardsSection: React.FC<OutcomeCardsSectionProps> = ({ items, className }) => {
  return (
    <section className={["microsite-outcomes-cards-section", className].filter(Boolean).join(" ")}>
      <div className="container mx-auto px-12">
        <div className="microsite-outcomes-cards-grid">
          {items.map((item) => (
            <article className="microsite-outcome-card" key={item.id}>
              <div className="microsite-outcome-card-content">
                <p className="microsite-outcome-card-number">{item.number}</p>
                <h3 className="microsite-outcome-card-title">{item.title}</h3>
                <p className="microsite-outcome-card-description">{item.description}</p>

                <div className="microsite-outcome-card-metrics">
                  {item.metrics.map((metric) => (
                    <div className="microsite-outcome-card-metric" key={`${item.id}-${metric.value}-${metric.label}`}>
                      <p className="microsite-outcome-card-metric-value">{metric.value}</p>
                      <p className="microsite-outcome-card-metric-label">{metric.label}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="microsite-outcome-card-image-wrap" aria-hidden="true">
                <img src={item.imageSrc} alt={item.imageAlt} className="microsite-outcome-card-image" loading="lazy" />
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
};

export default OutcomeCardsSection;
