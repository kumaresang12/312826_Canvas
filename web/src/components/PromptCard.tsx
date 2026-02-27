import { Typography } from '@reinvention-ai/canvas-core';
import React from 'react';

import Stars from '/images/stars.svg';

interface PromptCardProps {
  category: string;
  title: string;
}

const PromptCard: React.FC<PromptCardProps> = ({ category, title }) => {
  return (
    <article className="prompt-card-shell rounded-2xl">
      <div className="prompt-card-wrapper rounded-xl p-spacing-xs">
        <div className="prompt-card h-full rounded-lg p-spacing-md sm:p-spacing-lg">
          <Typography variant="helper" className="prompt-card-category text-text-secondary block">
            {category}
          </Typography>
          <div className="prompt-card-divider" aria-hidden="true" />
          <div className="prompt-card-content flex items-start gap-spacing-sm">
            <img
              src={Stars}
              alt=""
              className="prompt-card-icon object-contain flex-shrink-0 mt-spacing-xs"
              width={16}
              height={16}
            />
            <Typography variant="body-md" className="prompt-card-title text-left text-text-primary">
              {title}
            </Typography>
          </div>
        </div>
      </div>
    </article>
  );
};

export default PromptCard;
