import React, { useState } from "react";
import { LuExternalLink } from "react-icons/lu";

import type { LinkItem } from "../../hooks/sessionTypes";

interface LinkCardProps {
  links: LinkItem[];
}

export function LinkCard({ links }: LinkCardProps) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  if (links.length === 0) return null;

  return (
    <div className="link-card">
      {links.map((link, index) => (
        <a
          key={index}
          href={link.url}
          target="_blank"
          rel="noopener noreferrer"
          className={`link-card__item${hoveredIndex === index ? " link-card__item--hovered" : ""}`}
          onMouseEnter={() => setHoveredIndex(index)}
          onMouseLeave={() => setHoveredIndex(null)}
        >
          <span className={`link-card__dot${hoveredIndex === index ? " link-card__dot--active" : ""}`} />
          <span className="link-card__label">{link.label}</span>
          <LuExternalLink className="link-card__icon" aria-hidden="true" />
        </a>
      ))}
    </div>
  );
}
