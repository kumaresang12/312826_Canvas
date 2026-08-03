import React, { useMemo, useState } from 'react';
import type { SimpleStep, StudioFormState } from '../../../types/studio';
import { StudioTextArea } from '../StudioTextArea';
import { ChevronRightIcon } from '../StudioIcons';
import { StepShell } from './StepShell';
import { ReviewCompiledPrompt } from '../review/ReviewCompiledPrompt';
import { ReviewReadiness } from '../review/ReviewReadiness';
import { ReviewSectionCard } from '../review/ReviewSectionCard';
import {
  buildCompiledSystemPrompt,
  evaluationReviewRows,
  getReviewReadinessItems,
  guardrailsReviewRows,
  hostingReviewRows,
  identityReviewRows,
  instructionReviewRows,
  knowledgeReviewRows,
  modelReviewRows,
  versioningReviewRows,
} from '../review/reviewModel';

export type ReviewStepProps = {
  state: StudioFormState;
  onStateChange: React.Dispatch<React.SetStateAction<StudioFormState>>;
  onEdit: (step: SimpleStep) => void;
};

/**
 * Review & Handoff — Lovable summary of all studio steps + readiness + compiled prompt.
 * @see https://lovable.dev/projects/46b35f65-2254-4878-9d28-b7978b34c993
 */
export const ReviewStep: React.FC<ReviewStepProps> = ({ state, onStateChange, onEdit }) => {
  const [promptOpen, setPromptOpen] = useState(false);

  const readiness = useMemo(() => getReviewReadinessItems(state), [state]);
  const compiled = useMemo(() => buildCompiledSystemPrompt(state), [state]);

  const patchSettings = (partial: Partial<StudioFormState['agentSettings']>) =>
    onStateChange((prev) => ({
      ...prev,
      agentSettings: { ...prev.agentSettings, ...partial },
    }));

  return (
    <StepShell
      title="Review & Handoff"
      subtitle="Verify everything and generate the handoff."
    >
      <div
        data-testid="studio-review-step"
        style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', width: '100%' }}
      >
        <ReviewReadiness items={readiness} onFix={onEdit} />

        <ReviewSectionCard
          title="Identity & ownership"
          testId="studio-review-identity"
          onEdit={() => onEdit('identity')}
          rows={identityReviewRows(state)}
        />

        <ReviewSectionCard
          title="Instruction"
          testId="studio-review-instruction"
          onEdit={() => onEdit('instructions')}
          rows={instructionReviewRows(state)}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <button
              type="button"
              aria-expanded={promptOpen}
              onClick={() => setPromptOpen((o) => !o)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                margin: 0,
                padding: 0,
                border: 'none',
                background: 'transparent',
                color: 'var(--color-fg-brand-primary, #46afb8)',
                font: 'inherit',
                fontSize: 13,
                fontWeight: 500,
                cursor: 'pointer',
                width: 'fit-content',
              }}
            >
              <span
                style={{
                  display: 'inline-flex',
                  transform: promptOpen ? 'rotate(90deg)' : 'none',
                  transition: 'transform 0.15s ease',
                }}
              >
                <ChevronRightIcon />
              </span>
              System prompt
            </button>
            {promptOpen ? (
              <pre
                data-testid="studio-review-system-prompt"
                style={{
                  margin: 0,
                  padding: 12,
                  borderRadius: 8,
                  border: '1px solid var(--color-border-secondary, #e5e7eb)',
                  background: 'var(--color-bg-secondary, #f9fafb)',
                  fontSize: 12,
                  lineHeight: 1.5,
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-word',
                  color: 'var(--color-text-primary, #1e293b)',
                  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                }}
              >
                {state.systemPrompt.trim() || '—'}
              </pre>
            ) : null}
          </div>
        </ReviewSectionCard>

        <ReviewSectionCard
          title="Model configuration"
          testId="studio-review-model"
          onEdit={() => onEdit('model')}
          rows={modelReviewRows(state)}
        />

        <ReviewSectionCard
          title="Connectors"
          testId="studio-review-connectors"
          onEdit={() => onEdit('connectors')}
          emptyMessage="No connectors configured."
        />

        <ReviewSectionCard
          title="Knowledge"
          testId="studio-review-knowledge"
          onEdit={() => onEdit('knowledge')}
          rows={knowledgeReviewRows(state)}
        />

        <ReviewSectionCard
          title="Tools & integrations"
          testId="studio-review-tools"
          onEdit={() => onEdit('tools')}
          emptyMessage="No tools configured."
        />

        <ReviewSectionCard
          title="Skills"
          testId="studio-review-skills"
          onEdit={() => onEdit('skills')}
          emptyMessage="No skills configured."
        />

        <ReviewSectionCard
          title="Guardrails & policies"
          testId="studio-review-guardrails"
          onEdit={() => onEdit('guardrails')}
          rows={guardrailsReviewRows(state)}
        />

        <ReviewSectionCard
          title="Evaluation"
          testId="studio-review-evaluation"
          onEdit={() => onEdit('agentSettings')}
          rows={evaluationReviewRows()}
        />

        <ReviewSectionCard
          title="Hosting & runtime"
          testId="studio-review-hosting"
          onEdit={() => onEdit('agentSettings')}
          rows={hostingReviewRows(state)}
        />

        <ReviewSectionCard
          title="Versioning & changelog"
          testId="studio-review-versioning"
          onEdit={() => onEdit('agentSettings')}
          rows={versioningReviewRows(state)}
        >
          <StudioTextArea
            label="Change notes for this version"
            value={state.agentSettings.releaseNotes}
            onChange={(releaseNotes) => patchSettings({ releaseNotes })}
            placeholder="What changed in this version"
            rows={4}
          />
          <p style={{ margin: 0, fontSize: 13, color: 'var(--color-text-secondary, #64748b)' }}>
            History — {state.agentSettings.versionControlEnabled ? 'enabled' : '—'}
          </p>
        </ReviewSectionCard>

        <ReviewCompiledPrompt prompt={compiled} onEdit={() => onEdit('instructions')} />
      </div>
    </StepShell>
  );
};
