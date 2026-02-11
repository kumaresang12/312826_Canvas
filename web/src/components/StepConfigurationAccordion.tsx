import { Typography } from '@reinvention-ai/canvas-core';
import type { FC } from 'react';
import { useCallback, useEffect, useState } from 'react';
import { MdChevronRight } from 'react-icons/md';

import { useRightPanel } from '../contexts/RightPanelContext';

import StepConfigPanel from './StepConfigPanel';
import StepsList from './StepsList';

/**
 * Step Configuration Accordion Component
 *
 * A collapsible accordion that appears at the bottom of the screen.
 * Expands to show StepConfigPanel when step configuration is opened.
 */
const StepConfigurationAccordion: FC = () => {
  const { contentProps, showChat, openStepConfig } = useRightPanel();
  const [isExpanded, setIsExpanded] = useState(false);

  // Auto-expand when step config is opened via context
  useEffect(() => {
    if (contentProps) {
      setIsExpanded(true);
    }
  }, [contentProps]);

  const handleToggle = useCallback(() => {
    if (!isExpanded) {
      // Expanding: open step config if not already open
      if (!contentProps) {
        openStepConfig();
      }
      setIsExpanded(true);
    } else {
      // Collapsing: close and clear content
      setIsExpanded(false);
      if (contentProps) {
        showChat();
      }
    }
  }, [isExpanded, contentProps, showChat, openStepConfig]);

  return (
    <div className="relative w-full shrink-0 z-10 bg-[var(--color-bg-accordion)] border-t border-[var(--color-border-default)] flex flex-col max-h-[40vh] transition-[max-height] duration-[var(--transition-base)]">
      {/* Accordion Header - Only show when collapsed */}
      {!isExpanded && (
        <button
          type="button"
          onClick={handleToggle}
          className="flex items-center justify-between px-6 py-4 border-0 cursor-pointer transition-colors duration-[var(--transition-base)] min-h-[56px] hover:bg-[var(--color-bg-hover-light)]"
          aria-expanded={isExpanded}
          aria-controls="step-config-accordion-content"
        >
          <Typography
            variant="h4"
            as="span"
            className="text-sm font-semibold text-[var(--color-text-primary)] m-0"
          >
            Step Configuration
          </Typography>
          <MdChevronRight
            className={`w-5 h-5 text-[var(--color-text-secondary)] transition-transform duration-[var(--transition-base)] shrink-0 ${isExpanded ? 'rotate-90' : ''}`}
            aria-hidden="true"
          />
        </button>
      )}

      {/* Accordion Content - Two Column Layout */}
      {isExpanded && (
        <div
          id="step-config-accordion-content"
          className="flex-1 overflow-hidden p-0 min-h-0 bg-[var(--color-bg-accordion)] border-t border-[var(--color-border-default)] flex flex-col"
        >
          <div className="flex flex-row h-full w-full overflow-hidden">
            {/* Left Column: Steps List */}
            <div className="w-[300px] shrink-0 border-r border-[var(--color-border-default)] bg-[var(--color-bg-accordion)] overflow-y-auto flex flex-col">
              <StepsList selectedStepId={contentProps?.stepId} />
            </div>
            {/* Right Column: Step Config Panel */}
            <div className="flex-1 min-w-0 overflow-hidden flex flex-col h-full bg-[var(--color-bg-accordion)]">
              <StepConfigPanel
                stepId={contentProps?.stepId}
                phaseId={contentProps?.phaseId}
                step={contentProps?.step}
                journeyId={contentProps?.journeyId}
                onClose={() => {
                  setIsExpanded(false);
                  showChat();
                }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default StepConfigurationAccordion;
