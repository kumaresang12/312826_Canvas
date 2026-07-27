import type { FC } from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useGetJourneyDraft, useUpdateJourneyDraft } from '../api/session-api';
import { useCanvasSessionStore, useDraftStreamStore, useStrategyFlowStore } from '../stores';
import { useIsStepLocked } from '../stores/stepProgressStore';
import type { StrategyFlowStep } from '../utils/journeyFlowTypes';
import { getStepDisplayDescription, getStepDisplayTitle } from '../utils/journeyFlowTypes';
import {
  applyStepConfigUpdateToDocument,
  getAllStepsFromFlowDocument,
} from '../utils/journeyFlowStepUpdates';

import correctIcon from '../icons/correct.svg';
import gitMergeIcon from '../icons/git-merge.svg';
import xIcon from '../icons/x.svg';
import StepAgent from './StepAgent';
import StepExecutionHistory from './StepExecutionHistory';
import StepOverview, {
  getInitialStepOverviewFormData,
  getStepOverviewFormErrors,
  isStepOverviewFormValid,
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
  isTemplateReadOnly: boolean;
}

const StepConfigPanel: FC<StepConfigPanelProps> = ({
  stepId,
  phaseId: _phaseId,
  journeyId: journeyIdProp,
  step: stepProp,
  onClose,
  onExploreMarketplace: _onExploreMarketplace,
  isTemplateReadOnly,
}) => {
  const { t } = useTranslation('journey');
  const { t: tCommon } = useTranslation('common');
  const { document: storeDocument, updateDocument, getDocumentOrEmpty } = useStrategyFlowStore();
  const sessionJourneyId = useCanvasSessionStore((s) => s.journeyId);
  const journeyId = journeyIdProp ?? sessionJourneyId;
  const updateJourneyDraft = useUpdateJourneyDraft();
  const getJourneyDraft = useGetJourneyDraft();
  const draftStreamHandlers = useDraftStreamStore((s) => s.handlers);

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
  const isStepLocked = useIsStepLocked(
    step ? { stepUuid: step.stepUuid, id: step.id, stepIndex: step.stepIndex, status: step.status } : null,
  );
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  // Initialize form data from step when step changes (step comes from store)
  useEffect(() => {
    if (step) {
      const executionModeValue = (step.execution_mode as string) ?? (step.executionMode as string);
      const validExecutionMode = executionModeValue === 'agent' || executionModeValue === 'human' ? executionModeValue : 'agent';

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

  const isOverviewFormValid = useMemo(
    () => isStepOverviewFormValid(overviewFormData),
    [overviewFormData],
  );
  const overviewFieldErrors = useMemo(
    () => (!isOverviewFormValid ? getStepOverviewFormErrors(overviewFormData) : undefined),
    [isOverviewFormValid, overviewFormData],
  );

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

  const handleSaveStep = useCallback(async () => {
    const stepId = step?.id;
    if (!stepId || !step) {
      onClose?.();
      return;
    }

    if (!isStepOverviewFormValid(overviewFormData)) {
      return;
    }

    let baseDoc = storeDocument;
    if (
      !baseDoc ||
      ((baseDoc.phases?.length ?? 0) === 0 && (baseDoc.steps?.length ?? 0) === 0)
    ) {
      if (journeyId) {
        try {
          baseDoc = await getJourneyDraft(journeyId);
        } catch (err) {
          console.warn('[StepConfigPanel] Failed to load draft before save:', err);
        }
      }
    }

    if (!baseDoc) {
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

    const nextDoc = applyStepConfigUpdateToDocument(baseDoc, stepId, {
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
    });

    setIsSaving(true);
    try {
      updateDocument(() => nextDoc);
      if (journeyId) {
        await updateJourneyDraft(
          journeyId,
          nextDoc as Record<string, unknown>,
          undefined,
          draftStreamHandlers ?? undefined,
        );
      }
      onClose?.();
    } catch (err) {
      console.warn('[StepConfigPanel] Failed to save journey draft:', err);
    } finally {
      setIsSaving(false);
    }
  }, [
    step,
    storeDocument,
    overviewFormData,
    stepUsers,
    journeyId,
    draftStreamHandlers,
    getJourneyDraft,
    updateDocument,
    updateJourneyDraft,
    onClose,
  ]);

  // Get all top-level steps for the Map Step dropdown from central store only
  const availableSteps: Step[] = useMemo(() => {
    const doc = storeDocument ?? getDocumentOrEmpty();
    return getAllStepsFromFlowDocument(doc)
      .filter((s) => s.parentStepId === null || s.parentStepId === '')
      .sort((a, b) => a.order - b.order)
      .map((s) => ({
        id: s.id,
        name: getStepDisplayTitle(s),
        order: s.order,
      }));
  }, [storeDocument, getDocumentOrEmpty]);



  const renderContent = () => {
    switch (activeTab) {
      case 'overview':
        return (
          <StepOverview
            formData={overviewFormData}
            onFormChange={handleOverviewFormChange}
            fieldErrors={overviewFieldErrors}
            step={step}
            steps={availableSteps}
            isTemplateReadOnly={isTemplateReadOnly}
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
            isTemplateReadOnly={isTemplateReadOnly}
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
              {t('stepConfig?.title')}
            </p>
            <p className="font-graphik font-normal text-text-secondary text-helper tracking-[-0.12px] h-[16px]">
              {step ? getStepDisplayTitle(step) : ''}
            </p>
          </div>
        </div>

        {/* Right side: Buttons and icons */}
        <div className="flex items-center gap-3">
          {/* <button
            type="button"
            onClick={handleApproveStep}
            className="h-[32px] px-3 rounded-[4px] bg-transparent border border-primary flex items-center justify-center text-text-primary text-helper font-graphik font-medium tracking-[-0.12px] leading-normal"
          >
            Approve Step
          </button> */}
          <div className="mx-1 h-[25.5px] w-px bg-border-default" />
          <button
            type="button"
            onClick={() => void handleSaveStep()}
            disabled={isSaving || isStepLocked || !isOverviewFormValid || isTemplateReadOnly}
            aria-label={
              isStepLocked
                ? 'Step is locked (completed or in-progress)'
                : !isOverviewFormValid
                  ? 'Step Name and Description are required to save'
                  : isSaving
                    ? 'Saving step'
                    : 'Save step'
            }
            title={
              isStepLocked
                ? 'Cannot edit a completed or in-progress step'
                : !isOverviewFormValid
                  ? 'Step Name and Description are required to save'
                  : undefined
            }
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
            aria-label={t('stepConfig?.closeStepConfig')}
            className="flex items-center justify-center w-8 h-8 rounded-[100px] border border-border-default p-0 transition-colors text-text-secondary hover:bg-bg-hover-light"
          >
            <img
              src={xIcon}
              alt={tCommon('actions?.close')}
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
        <div className="flex-1 min-h-0 relative overflow-hidden">
          <div
            ref={scrollContainerRef}
            className="h-full min-h-0 overflow-y-auto py-3 px-spacing-xxl [scrollbar-width:thin] [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-border-default"
          >
            {step ? (
              renderContent()
            ) : (
              <div style={{ padding: '20px', background: '#fff3cd', border: '1px solid #ffc107', borderRadius: '4px' }}>
                <p style={{ margin: 0, color: '#856404' }}>
                  {t('stepConfig?.noStepData', { stepId })}
                </p>
              </div>
            )}
          </div>

        </div>
      </div>
    </div>
  );
};

export default StepConfigPanel;
