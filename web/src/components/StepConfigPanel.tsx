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
  step: stepProp,
  onClose,
  onExploreMarketplace: _onExploreMarketplace,
}) => {
  const { document: storeDocument, updateDocument, getDocumentOrEmpty } = useStrategyFlowStore();

  // Resolve current step from central store; fall back to the passed step prop (e.g. hierarchical V3 step)
  const step = useMemo(() => {
    if (!stepId) return stepProp ?? null;
    const fromStore = storeDocument?.steps?.find((s) => s.id === stepId) ?? null;
    return fromStore ?? stepProp ?? null;
  }, [storeDocument, stepId, stepProp]);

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
    <div className="h-full flex flex-col overflow-hidden rounded-lg" style={{ background: '#f8f9fa', color: '#222', minHeight: '200px' }}>
      {/* Header with step name and close button */}
      <div className="flex items-center justify-between px-6 py-3 border-b" style={{ borderColor: '#e5e5e5', background: '#fff' }}>
        <div className="flex flex-col">
          <span className="text-sm font-semibold truncate" style={{ color: '#222' }}>
            {step ? getStepDisplayTitle(step) : 'Step Configuration'}
          </span>
          <span className="text-xs" style={{ color: '#666' }}>
            StepID: {stepId} | Has Step: {step ? 'Yes' : 'No'}
          </span>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close step configuration"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded"
            style={{ background: '#f0f0f0' }}
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        )}
      </div>

      {/* Content */}
      <div className="flex-1 relative overflow-auto" style={{ background: '#fff' }}>
        <div
          ref={scrollContainerRef}
          className="py-3 px-6"
          style={{ minHeight: '100px' }}
        >
          {step ? (
            renderContent()
          ) : (
            <div style={{ padding: '20px', background: '#fff3cd', border: '1px solid #ffc107', borderRadius: '4px' }}>
              <p style={{ margin: 0, color: '#856404' }}>
                No step data available. StepID: {stepId}
              </p>
            </div>
          )}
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
