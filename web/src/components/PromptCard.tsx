import { Typography } from '@reinvention-ai/canvas-core';
import React from 'react';

import Stars from '/images/stars.svg';

interface PromptCardProps {
  category: string;
  title: string;
  onClick?: () => void;
}

const PromptCard: React.FC<PromptCardProps> = ({ category, title, onClick }) => {
  const renderTitle = (value: string) => {
    const words = value.trim().split(/\s+/);
    if (words.length < 2) {
      return value;
    }

    const emphasisStartIndex = Math.max(words.length - 3, 0);
    const normalText = words.slice(0, emphasisStartIndex).join(' ');
    const emphasisText = words.slice(emphasisStartIndex).join(' ');

    return (
      <>
        {normalText.length > 0 ? `${normalText} ` : ''}
        <span className="prompt-card-title-emphasis">{emphasisText}</span>
      </>
    );
  };

  return (
    <article className="prompt-card-shell rounded-2xl">
      <div className="prompt-card-wrapper rounded-xl p-spacing-xs">
        <button
          type="button"
          className="prompt-card h-full rounded-lg p-spacing-md sm:p-spacing-lg"
          onClick={onClick}
        >
          <Typography className="prompt-card-category text-text-secondary block">
            {category}
          </Typography>
          <div className="prompt-card-divider" aria-hidden="true" />
          <div className="prompt-card-content flex items-start gap-spacing-sm">
            <img
              src={Stars}
              alt=""
              className="prompt-card-icon object-contain flex-shrink-0 mt-spacing-md"
              width={16}
              height={16}
            />
            <Typography variant="body-md" className="prompt-card-title text-left text-text-primary">
              {renderTitle(title)}
            </Typography>
          </div>
        </button>
      </div>
    </article>
  );
};

export default PromptCard;
