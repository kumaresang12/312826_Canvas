import { Typography } from '@reinvention-ai/canvas-core';
import type { FC } from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { MdChevronRight } from 'react-icons/md';

import { useRightPanel } from '../contexts/RightPanelContext';

import AgentMarketplacePanel from './AgentMarketplacePanel';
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
  const [showAgentMarketplace, setShowAgentMarketplace] = useState(false);
  const lastStepIdRef = useRef<string | null>(null);

  if (contentProps?.stepId) {
    lastStepIdRef.current = contentProps.stepId;
  }

  // Auto-expand when step config is opened via context
  useEffect(() => {
    if (contentProps) {
      setIsExpanded(true);
    }
  }, [contentProps]);

  // When accordion is collapsed, clear last step id so next open starts fresh
  useEffect(() => {
    if (!isExpanded) {
      lastStepIdRef.current = null;
      setShowAgentMarketplace(false);
    }
  }, [isExpanded]);

  useEffect(() => {
    setShowAgentMarketplace(false);
  }, [contentProps?.stepId]);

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
    <div
      className={`relative w-full shrink-0 z-10 bg-[var(--color-bg-default)] border-t border-[var(--color-border-default)] flex flex-col transition-[height] duration-[var(--transition-base)] ${isExpanded ? 'h-[40vh]' : 'max-h-[40vh]'}`}
    >
      {/* Accordion Header - Only show when collapsed */}
      {!isExpanded && (
        <button
          type="button"
          onClick={handleToggle}
          className="flex items-center justify-between px-6 py-4 border-0 cursor-pointer transition-colors duration-[var(--transition-base)] min-h-[56px]"
          aria-expanded={isExpanded}
          aria-controls="step-config-accordion-content"
        >
          <Typography
            variant="h3"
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

      {/* Accordion Content - Two Column Layout; fixed height when expanded so tab switch doesn't resize */}
      {isExpanded && (
        <div
          id="step-config-accordion-content"
          className="step-config-accordion-content flex-1 overflow-hidden p-0 min-h-0 h-full bg-white border-t border-[var(--color-border-default)] flex flex-col"
        >
          {showAgentMarketplace ? (
            <div className="flex-1 min-h-0 h-full bg-white">
              <AgentMarketplacePanel onBack={() => setShowAgentMarketplace(false)} />
            </div>
          ) : (
            <div className="flex flex-row h-full w-full overflow-hidden bg-white">
              <div className="w-[331px] shrink-0 border-r border-[var(--color-border-default)] bg-white overflow-y-auto flex flex-col">
                <StepsList selectedStepId={contentProps?.stepId ?? lastStepIdRef.current} />
              </div>
              <div className="flex-1 min-w-0 overflow-hidden flex flex-col h-full bg-white">
                <StepConfigPanel
                  stepId={contentProps?.stepId}
                  phaseId={contentProps?.phaseId}
                  step={contentProps?.step}
                  journeyId={contentProps?.journeyId}
                  onExploreMarketplace={() => setShowAgentMarketplace(true)}
                  onClose={() => {
                    setIsExpanded(false);
                    showChat();
                  }}
                />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default StepConfigurationAccordion;
