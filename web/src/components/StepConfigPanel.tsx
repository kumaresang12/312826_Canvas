import type { FC } from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useStrategyFlowStore } from '../stores';
import type { StrategyFlowStep } from '../utils/journeyFlowTypes';
import { getStepDisplayDescription, getStepDisplayTitle } from '../utils/journeyFlowTypes';

import correctIcon from '../icons/correct.svg';
import gitMergeIcon from '../icons/git-merge.svg';
import xIcon from '../icons/x.svg';
import StepAgent from './StepAgent';
import StepExecutionHistory from './StepExecutionHistory';
import StepOverview, {
  getInitialStepOverviewFormData,
  type Step,
  type StepOverviewFormData,
} from './StepOverview';
import StepTabs, { type StepTabId } from './StepTabs';
import AssignMembers from './step-configuration/assign-members/AssignMembers';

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

  const [activeTab, setActiveTab] = useState<StepTabId>('overview');
  const [overviewFormData, setOverviewFormData] = useState<StepOverviewFormData>(
    getInitialStepOverviewFormData
  );
  const [stepUsers, setStepUsers] = useState<StrategyFlowStep['users']>(() => []);
  const [isSaving, setIsSaving] = useState(false);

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
    (users: StrategyFlowStep['users']) => {
      setStepUsers(users ?? []);
      const stepId = step?.id;
      if (stepId) {
        updateDocument((prev) => ({
          ...prev,
          steps: prev.steps.map((s) =>
            s.id === stepId ? { ...s, users: users ?? [] } : s,
          ),
        }));
      }
    },
    [step?.id, updateDocument],
  );

  const handleApproveStep = useCallback(() => {
    const stepId = step?.id;
    if (!stepId) return;

    updateDocument((prev) => ({
      ...prev,
      steps: prev.steps.map((s) =>
        s.id === stepId ? { ...s, status: 'ready' } : s,
      ),
    }));
  }, [step?.id, updateDocument]);

  const handleSaveStep = useCallback(async () => {
    const stepId = step?.id;
    if (!stepId || !step || !storeDocument) {
      onClose?.();
      return;
    }

    const resolvedMapStepId = overviewFormData.mappedStepId ?? step.mapStepId ?? null;
    const hasDescription = overviewFormData.description.trim().length > 0;
    const hasMappedStep =
      resolvedMapStepId != null && String(resolvedMapStepId).trim().length > 0;
    const isManuallyAddedStep =
      step.mapStepId === null || step.mapStepId === undefined;
    const hasDefinitionDetails = hasDescription && (isManuallyAddedStep || hasMappedStep);
    const nextDefinitionStatus =
      typeof step.definitionStatus === 'string' || isManuallyAddedStep
        ? hasDefinitionDetails
          ? 'defined'
          : 'draft'
        : undefined;
    const nextStatus = step.agent ? 'ready' : 'review';

    const nextDoc = {
      ...storeDocument,
      steps: storeDocument.steps.map((s) =>
        s.id === stepId
          ? {
              ...s,
              title: overviewFormData.stepName,
              description: overviewFormData.description,
              stepType: overviewFormData.stepType,
              execution_mode: overviewFormData.execution_mode,
              mapStepId: isManuallyAddedStep ? null : resolvedMapStepId,
              users: stepUsers ?? [],
              status: nextStatus,
              ...(nextDefinitionStatus !== undefined
                ? { definitionStatus: nextDefinitionStatus }
                : {}),
            }
          : s,
      ),
    };

    setIsSaving(true);
    try {
      updateDocument(() => nextDoc);
      onClose?.();
    } finally {
      setIsSaving(false);
    }
  }, [
    step,
    storeDocument,
    overviewFormData,
    stepUsers,
    updateDocument,
    onClose,
  ]);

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
      case 'assign-members':
        return (
          <AssignMembers
            onMembersChange={(m) =>
              handleStepUsersUpdate(m as StrategyFlowStep['users'])
            }
            onRegisterSave={() => {
              // Handle assign-members save if needed
            }}
            taskMeta={{
              project_id: '',
              project_name: '',
              chat_id: '',
              journey_id: '',
              step_id: step?.id ?? '',
              step_name: step ? getStepDisplayTitle(step) : '',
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
      {/* Header with Configuration title, Approve Step button, and icons */}
      <div className="flex items-center justify-between px-6 py-3 border-b" style={{ borderColor: '#e5e5e5', background: '#fff' }}>
        {/* Left side: Icon and labels */}
        <div className="flex items-center gap-3">
          <img
            src={gitMergeIcon}
            alt=""
            width="20"
            height="20"
            aria-hidden="true"
          />
          <div className="flex flex-col leading-4 not-italic">
            <p className="font-graphik font-medium text-text-primary text-body-sm tracking-[-0.14px] h-[16px] mb-[2px]">
              Configuration
            </p>
            <p className="font-graphik font-normal text-text-secondary text-helper tracking-[-0.12px] h-[16px]">
              {step ? getStepDisplayTitle(step) : ''}
            </p>
          </div>
        </div>

        {/* Right side: Buttons and icons */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleApproveStep}
            className="h-[32px] px-3 rounded-[4px] bg-transparent border border-primary flex items-center justify-center text-text-primary text-helper font-graphik font-medium tracking-[-0.12px] leading-normal"
          >
            Approve Step
          </button>
          <div className="mx-1 h-[25.5px] w-px bg-border-default" />
          <button
            type="button"
            onClick={() => void handleSaveStep()}
            disabled={isSaving}
            aria-label={isSaving ? 'Saving step' : 'Save step'}
            className="flex items-center justify-center w-8 h-8 rounded-[100px] border border-border-default p-0 transition-colors text-text-secondary hover:bg-bg-hover-light disabled:opacity-70 disabled:cursor-not-allowed"
          >
            <img
              src={correctIcon}
              alt=""
              width={18}
              height={18}
              aria-hidden="true"
            />
          </button>
          <button
            type="button"
            onClick={() => onClose?.()}
            aria-label="Close step configuration"
            className="flex items-center justify-center w-8 h-8 rounded-[100px] border border-border-default p-0 transition-colors text-text-secondary hover:bg-bg-hover-light"
          >
            <img
              src={xIcon}
              alt="Close"
              width={18}
              height={18}
              aria-hidden="true"
            />
          </button>
        </div>
      </div>

      {/* Main content with sidebar tabs */}
      <div className="flex-1 flex min-h-0">
        {/* Left vertical tabs sidebar */}
        <aside className="shrink-0 border-r border-border-muted pt-0 pb-4 bg-bg-white">
          <StepTabs
            activeTab={activeTab}
            onTabChange={setActiveTab}
            orientation="vertical"
            allowAgent={true}
          />
        </aside>

        {/* Right content area */}
        <div className="flex-1 relative overflow-hidden">
          <div
            ref={scrollContainerRef}
            className="h-full overflow-y-auto py-3 px-spacing-xxl [&::-webkit-scrollbar]:hidden [scrollbar-width:none] [-ms-overflow-style:none]"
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
    </div>
  );
};

export default StepConfigPanel;
