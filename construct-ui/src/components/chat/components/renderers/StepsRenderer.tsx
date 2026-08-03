import React from 'react';

import type { StepItem } from '../../chatTypes';

interface StepsRendererProps {
  steps: StepItem[];
}

/**
 * Renders structured step cards from assistant messages that include
 * a `structuredData.steps` array.
 */
export const StepsRenderer: React.FC<StepsRendererProps> = ({ steps }) => {
  if (!steps.length) return null;

  return (
    <div className="chat-steps">
      {steps.map((step, i) => (
        <div key={i} className="chat-steps__card">
          <span className="chat-steps__number">{step['Step No.']}</span>
          <div className="chat-steps__body">
            <p className="chat-steps__name">{step['Step Name']}</p>
            {step.Description && (
              <p className="chat-steps__description">{step.Description}</p>
            )}
            {step['Pre-Requisite'] && (
              <p className="chat-steps__prerequisite">
                Requires: {step['Pre-Requisite']}
              </p>
            )}
          </div>
        </div>
      ))}
    </div>
  );
};
