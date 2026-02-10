import React from 'react';

/**
 * Step Item Interface
 * Matches the JSON structure from the streaming API
 */
export interface StepItem {
  'Step No.': string;
  'Step Name': string;
  Description: string;
  'Pre-Requisite': string | null;
}

interface StepsRendererProps {
  steps: StepItem[];
}

/**
 * Steps Renderer Component
 * Renders structured step data in a clean, readable format
 */
export default function StepsRenderer({ steps }: StepsRendererProps) {
  if (!steps || !Array.isArray(steps) || steps.length === 0) {
    return null;
  }

  return (
    <div className="app-chat__steps-container">
      {steps.map((step, index) => (
        <div key={index} className="app-chat__step-card">
          <div className="app-chat__step-number">{step['Step No.']}</div>
          <div className="app-chat__step-name">{step['Step Name']}</div>
          <div className="app-chat__step-description">{step.Description}</div>
          {step['Pre-Requisite'] && (
            <div className="app-chat__step-prerequisite">Pre-req: {step['Pre-Requisite']}</div>
          )}
        </div>
      ))}
    </div>
  );
}
