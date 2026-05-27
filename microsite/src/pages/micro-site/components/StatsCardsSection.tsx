import React from "react";

interface StatsCardItem {
  value: string;
  description: string;
}

interface StatsCardsSectionProps {
  items?: StatsCardItem[];
  className?: string;
}

const defaultItems: StatsCardItem[] = [
  {
    value: "33%",
    description: "of enterprise software applications will include agentic AI by 2028.",
  },
  {
    value: "15%",
    description: "of day-to-day work decisions will be made autonomously by 2028.",
  },
  {
    value: "8%",
    description: "of technology organizations are genuinely scaling Agent AI across the Digital Core.",
  },
];

const StatsCardsSection: React.FC<StatsCardsSectionProps> = ({
  items = defaultItems,
  className,
}) => {
  return (
    <section className={["digital-core-stats-section", className].filter(Boolean).join(" ")}>
      <div className="container mx-auto px-6">
        <div className="digital-core-stats-grid">
          {items.map((item, index) => (
            <article className="digital-core-stat-card" key={`${item.value}-${index}`}>
              <div className="digital-core-stat-value-wrap" aria-hidden="true">
                <span className="digital-core-stat-value-shadow">{item.value}</span>
                <span className="digital-core-stat-value">{item.value}</span>
              </div>
              <p className="digital-core-stat-description">{item.description}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
};

export default StatsCardsSection;
