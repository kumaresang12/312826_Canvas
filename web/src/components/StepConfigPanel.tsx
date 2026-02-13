import type { FC } from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useStrategyFlowStore } from '../contexts/JourneyFlowStoreContext';
import strategyFlowJson from '../data/journey-flow.json';
import type {
  StrategyFlowDocument,
  StrategyFlowStep,
  StrategyFlowStepUser,
} from '../utils/journeyFlowTypes';
import { assertValidStrategyFlow, normalizeStrategyFlowDocument } from '../utils/journeyFlowTypes';

import StepAgent from './StepAgent';
import StepExecutionHistory from './StepExecutionHistory';
import StepOverview, {
  getInitialStepOverviewFormData,
  type Step,
  type StepOverviewFormData,
} from './StepOverview';
import StepTabs, { type StepTabId } from './StepTabs';
import StepUsers from './StepUsers';

function getInitialDoc(): StrategyFlowDocument {
  const raw = strategyFlowJson as unknown;
  const doc = normalizeStrategyFlowDocument(raw);
  assertValidStrategyFlow(doc);
  return doc;
}

interface StepConfigPanelProps {
  stepId?: string | null;
  phaseId?: string | null;
  /** Full step data from strategy flow (when opened by clicking a step node). */
  journeyId?: string | null;
  step?: StrategyFlowStep | null;
  /** Optional close handler for the panel. */
  onClose?: () => void;
}

const StepConfigPanel: FC<StepConfigPanelProps> = ({
  stepId: _stepId,
  phaseId: _phaseId,
  step,
  onClose,
}) => {
  // NOTE: props are currently unused in this initial UI stub. They are
  // intentionally underscore-prefixed to avoid unused-variable lint errors.
  // TODO: when wiring data loading, use `stepId`/`phaseId` to fetch step details
  // and call `onClose` from a close action in the panel header.
  const { updateDocument } = useStrategyFlowStore();
  const [activeTab, setActiveTab] = useState<StepTabId>('overview');
  const [overviewFormData, setOverviewFormData] = useState<StepOverviewFormData>(
    getInitialStepOverviewFormData
  );
  const [stepUsers, setStepUsers] = useState<StrategyFlowStepUser[]>(() => step?.users ?? []);

  // Initialize form data from step when step changes
  useEffect(() => {
    if (step) {
      setOverviewFormData({
        stepName: step.title || '',
        description: step.description || '',
        stepType: step.stepType || '',
        mappedStepId: step.mapStepId || undefined,
        selectedFile: null,
      });
      setStepUsers(step.users ?? []);
    } else {
      setOverviewFormData(getInitialStepOverviewFormData());
      setStepUsers([]);
    }
  }, [step]);

  const handleOverviewFormChange = useCallback((data: StepOverviewFormData) => {
    setOverviewFormData(data);
  }, []);

  const handleStepUsersUpdate = useCallback(
    (users: StrategyFlowStepUser[]) => {
      setStepUsers(users);
      const stepId = step?.id;
      if (stepId) {
        updateDocument((prev) => ({
          ...prev,
          steps: prev.steps.map((s) =>
            s.id === stepId ? { ...s, users } : s
          ),
        }));
      }
    },
    [step?.id, updateDocument]
  );

  // Get all top-level steps for the Map Step dropdown
  const availableSteps: Step[] = useMemo(() => {
    const doc = getInitialDoc();
    return doc.steps
      .filter((s) => s.parentStepId === null)
      .sort((a, b) => a.order - b.order)
      .map((s) => ({
        id: s.id,
        name: s.title,
        order: s.order,
      }));
  }, []);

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
        return <StepAgent step={step} />;
      case 'users':
        return (
          <StepUsers
            step={step ? { ...step, users: stepUsers } : null}
            onUpdateUsers={handleStepUsersUpdate}
          />
        );
      case 'history':
        return <StepExecutionHistory />;
      default:
        return null;
    }
  };

  return (
    <div className="h-full flex flex-col overflow-hidden rounded-lg bg-bg-muted/70 font-sans">
      <div className="px-6 pb-0 border-b border-border-muted">
        <div className="-mx-6 h-px bg-border-muted" />

        <StepTabs activeTab={activeTab} onTabChange={setActiveTab} onClose={onClose} />
      </div>

      {/* Content */}
      <div className="flex-1 relative overflow-hidden">
        <div
          ref={scrollContainerRef}
          className="h-full overflow-y-auto py-3 px-[40px] [&::-webkit-scrollbar]:hidden [scrollbar-width:none] [-ms-overflow-style:none]"
        >
          {renderContent()}
        </div>
        {/* Custom scroll indicator line */}
        <div
          className="absolute right-0 w-[2px] bg-[#DFE7E8] pointer-events-none"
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
