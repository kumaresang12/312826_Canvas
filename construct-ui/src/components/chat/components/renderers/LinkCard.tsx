import React from 'react';
import { LinkExternal01 } from '@untitledui/icons';

import type { LinkItem } from '../../chatTypes';

interface LinkCardProps {
  links: LinkItem[];
}

/**
 * Renders a row of reference link cards below an assistant message.
 */
export const LinkCard: React.FC<LinkCardProps> = ({ links }) => {
  if (!links.length) return null;

  return (
    <div className="link-card">
      {links.map((link, i) => (
        <a
          key={i}
          href={link.url}
          target="_blank"
          rel="noopener noreferrer"
          className="link-card__item"
        >
          <span className="link-card__dot" aria-hidden />
          <div className="link-card__content">
            <span className="link-card__label">{link.label}</span>
            {link.badge && <span className="link-card__badge">{link.badge}</span>}
            {link.description && (
              <span className="link-card__description">{link.description}</span>
            )}
          </div>
          <LinkExternal01 aria-hidden className="link-card__icon" />
        </a>
      ))}
    </div>
  );
};
