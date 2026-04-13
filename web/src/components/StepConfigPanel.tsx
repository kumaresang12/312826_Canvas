import type { FC } from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useStrategyFlowStore } from '../stores';
import type { StrategyFlowStep } from '../utils/journeyFlowTypes';
import { getStepDisplayDescription, getStepDisplayTitle } from '../utils/journeyFlowTypes';

import StepAgent from './StepAgent';
import StepExecutionHistory from './StepExecutionHistory';
import StepOverview, {
  getInitialStepOverviewFormData,
  type Step,
  type StepOverviewFormData,
} from './StepOverview';
import type { StepTabId } from './StepTabs';

interface StepConfigPanelProps {
  stepId?: string | null;
  /** @deprecated Not currently used; step is resolved from central store by stepId. */
  phaseId?: string | null;
  /** @deprecated Step is resolved from central store by stepId; kept for backwards compatibility. */
  journeyId?: string | null;
  /** @deprecated Step is resolved from central store by stepId; kept for backwards compatibility. */
  step?: StrategyFlowStep | null;
  /** Optional close handler for the panel. */
  onClose?: () => void;
  onExploreMarketplace?: () => void;
}

const StepConfigPanel: FC<StepConfigPanelProps> = ({
  stepId,
  phaseId: _phaseId,
  step: _stepProp,
  onClose: _onClose,
  // onClose,
  onExploreMarketplace: _onExploreMarketplace,
}) => {
  const { document: storeDocument, updateDocument, getDocumentOrEmpty } = useStrategyFlowStore();

  // Resolve current step from central store only (same journey JSON used to draw the flowchart)
  const step = useMemo(() => {
    if (!stepId || !storeDocument) return null;
    return storeDocument.steps.find((s) => s.id === stepId) ?? null;
  }, [storeDocument, stepId]);

  const [activeTab, _setActiveTab] = useState<StepTabId>('overview');
  const [overviewFormData, setOverviewFormData] = useState<StepOverviewFormData>(
    getInitialStepOverviewFormData
  );

  // Initialize form data from step when step changes (step comes from store)
  useEffect(() => {
    if (step) {
      const executionModeValue = (step.execution_mode as string) ?? (step.executionMode as string);
      const validExecutionMode = executionModeValue === 'agent' || executionModeValue === 'human' ? executionModeValue : (step.agent ? 'agent' : 'human');

      setOverviewFormData({
        stepName: getStepDisplayTitle(step),
        description: getStepDisplayDescription(step),
        stepType: step.stepType || '',
        execution_mode: validExecutionMode,
        mappedStepId: step.mapStepId || undefined,
        selectedFile: null,
      });
    } else {
      setOverviewFormData(getInitialStepOverviewFormData());
    }
  }, [step]);

  const handleOverviewFormChange = useCallback((data: StepOverviewFormData) => {
    setOverviewFormData(data);
  }, []);


  // Get all top-level steps for the Map Step dropdown from central store only
  const availableSteps: Step[] = useMemo(() => {
    const doc = getDocumentOrEmpty();
    return doc.steps
      .filter((s) => s.parentStepId === null || s.parentStepId === '')
      .sort((a, b) => a.order - b.order)
      .map((s) => ({
        id: s.id,
        name: getStepDisplayTitle(s),
        order: s.order,
      }));
  }, [storeDocument]);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [scrollIndicatorTop, setScrollIndicatorTop] = useState(0);

  const INDICATOR_HEIGHT = 77;

  const calculateScrollIndicator = useCallback(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    const { scrollTop, scrollHeight, clientHeight } = container;
    const scrollableHeight = scrollHeight - clientHeight;

    if (scrollableHeight <= 0) {
      setScrollIndicatorTop(0);
      return;
    }

    const scrollPercentage = scrollTop / scrollableHeight;
    const availableHeight = clientHeight - INDICATOR_HEIGHT;
    const top = scrollPercentage * availableHeight;

    setScrollIndicatorTop(Math.max(0, Math.min(top, availableHeight)));
  }, []);

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    const handleScroll = () => {
      requestAnimationFrame(calculateScrollIndicator);
    };

    container.addEventListener('scroll', handleScroll, { passive: true });
    calculateScrollIndicator();

    const resizeObserver = new ResizeObserver(calculateScrollIndicator);
    resizeObserver.observe(container);

    return () => {
      container.removeEventListener('scroll', handleScroll);
      resizeObserver.disconnect();
    };
  }, [calculateScrollIndicator, activeTab]);

  const renderContent = () => {
    switch (activeTab) {
      case 'overview':
        return (
          <StepOverview
            formData={overviewFormData}
            onFormChange={handleOverviewFormChange}
            step={step}
            steps={availableSteps}
          />
        );
      case 'agent':
        return (
          <StepAgent
            step={step}
            committedAgent={step?.agent ?? null}
            onSelectPendingAgent={(newAgent) => {
              const currentStepId = step?.id;
              if (!currentStepId) return;
              const resolvedAgent = (newAgent as StrategyFlowStep['agent']) ?? null;
              updateDocument((prev) => ({
                ...prev,
                steps: prev.steps.map((s) =>
                  s.id === currentStepId
                    ? { ...s, agent: resolvedAgent, status: resolvedAgent ? 'ready' : 'review' }
                    : s
                ),
              }));
            }}
          />
        );
      // case 'users':
      //   return (
      //     <StepUsers
      //       step={step ? { ...step, users: stepUsers } : null}
      //       onUpdateUsers={handleStepUsersUpdate}
      //     />
      //   );
      case 'history':
        return <StepExecutionHistory />;
      default:
        return null;
    }
  };

  return (
    <div className="h-full flex flex-col overflow-hidden rounded-lg bg-bg-muted/70 font-sans text-text-primary">
      <div className="px-6 pb-0 border-b border-border-muted">
        <div className="-mx-6 h-px bg-border-muted" />
      </div>

      {/* Content */}
      <div className="flex-1 relative overflow-hidden">
        <div
          ref={scrollContainerRef}
          className="h-full overflow-y-auto py-3 px-spacing-xxl [&::-webkit-scrollbar]:hidden [scrollbar-width:none] [-ms-overflow-style:none]"
        >
          {renderContent()}
        </div>
        {/* Custom scroll indicator line */}
        <div
          className="absolute right-0 w-size-hairline bg-border-default pointer-events-none"
          style={{
            top: `${scrollIndicatorTop}px`,
            height: INDICATOR_HEIGHT,
            transition: 'top 100ms',
          }}
        />
      </div>
    </div>
  );
};

export default StepConfigPanel;
