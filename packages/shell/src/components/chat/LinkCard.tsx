import React from "react";
import { LuExternalLink } from "react-icons/lu";

import type { LinkItem } from "../../hooks/sessionTypes";

interface LinkCardProps {
  links: LinkItem[];
}

export function LinkCard({ links }: LinkCardProps) {
  if (!links || links.length === 0) return null;

  return (
    <div className="link-card">
      {links.map((link) => (
        <a
          key={`${link.url}-${link.label}`}
          href={link.url}
          target="_blank"
          rel="noopener noreferrer"
          className="link-card__item"
        >
          <span className="link-card__dot" />
          <div className="link-card__content">
            <div className="link-card__title-row">
              <span className="link-card__label" title={link.label}>
                {link.label}
              </span>
              {link.badge && <span className="link-card__badge">{link.badge}</span>}
            </div>
            {link.description && (
              <span className="link-card__description" title={link.description}>
                {link.description}
              </span>
            )}
          </div>
          <LuExternalLink className="link-card__icon" aria-hidden="true" />
        </a>
      ))}
    </div>
  );
}
