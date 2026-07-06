import React from "react";

const SectionCard: React.FC<{
  icon: React.ReactNode;
  title: React.ReactNode;
  subtitle?: string;
  children: React.ReactNode;
}> = ({ icon, title, subtitle, children }) => (
  <div className="pub-wizard__card">
    <div className="pub-wizard__card-header">
      <span className="pub-wizard__card-icon">{icon}</span>
      <div className="pub-wizard__card-title-wrap">
        <h3 className="pub-wizard__card-title">{title}</h3>
        {subtitle && <span className="pub-wizard__card-subtitle">{subtitle}</span>}
      </div>
    </div>
    <div className="pub-wizard__card-body">{children}</div>
  </div>
);

export default SectionCard;
