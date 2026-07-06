import React from 'react';
import { SparklesIcon } from '@riai/canvas-ui';
import './PromptCard.css';

export interface PromptCardProps {
  /** Optional small header label shown above the divider. */
  headerLabel?: string;
  /** Show or hide the header section. Default matches Figma screenshot: hidden. */
  showHeader?: boolean;
  /** Text before emphasis span. */
  titlePrefix?: string;
  /** Highlighted part of the sentence. */
  titleEmphasis?: string;
  className?: string;
}

/**
 * PromptCard
 *
 * Recreates Figma node 218:5405 from Re.AI design-system-sandbox.
 * Includes the 343 px bordered card, 32 px star icon, and mixed-weight headline.
 */
export const PromptCard: React.FC<PromptCardProps> = ({
  headerLabel = 'CALs / Sales',
  showHeader = false,
  titlePrefix = 'Identifies stalled accounts and ',
  titleEmphasis = 'recommends growth plays',
  className,
}) => {
  const rootClassName = ['prompt-card', className].filter(Boolean).join(' ');

  return (
    <article className={rootClassName} data-node-id="218:5405">
      {showHeader && (
        <header className="prompt-card__header" data-node-id="217:4843">
          <p className="prompt-card__header-label" data-node-id="217:4844">
            {headerLabel}
          </p>
          <div className="prompt-card__divider" data-node-id="217:4845" />
        </header>
      )}

      <div className="prompt-card__content" data-node-id="217:4846">
        <div className="prompt-card__icon-wrap" data-node-id="217:4847" aria-hidden="true">
          <SparklesIcon size={32} />
        </div>

        <div className="prompt-card__body" data-node-id="217:4848">
          <p className="prompt-card__title" data-node-id="217:4850">
            <span className="prompt-card__title-base">{titlePrefix}</span>
            <span className="prompt-card__title-emphasis">{titleEmphasis}</span>
          </p>
        </div>
      </div>
    </article>
  );
};

export default PromptCard;
