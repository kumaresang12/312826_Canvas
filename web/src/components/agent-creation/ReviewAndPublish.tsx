import React from 'react';
import { LuFileText } from 'react-icons/lu';
import EditIcon from '../../icons/edit.svg';
import BotIcon from '../../icons/bot.png';
import type { AgentCreationState, AgentCreationStep } from './types';
import { DEFAULT_AGENT_TYPE, PERMISSION_LABELS } from './types';
import type { AgentStatusResponse } from '../../api/agent-api';
import { getAssetUrl } from '../../utils/assets';
// import { LuDownload } from 'react-icons/lu';
// import { downloadManifest } from './generateManifest';
import { MODEL_OPTIONS } from './AgentIntelligence';

interface ReviewAndPublishProps {
  agentState: AgentCreationState;
  agentId?: string;
  agentResponse?: AgentStatusResponse;
  onNavigateTo: (step: AgentCreationStep) => void;
  publishError?: string | null;
}

const SectionCard: React.FC<{
  title: string;
  onEdit: () => void;
  children: React.ReactNode;
}> = ({ title, onEdit, children }) => (
  <div className="w-full bg-white dark:bg-[#111827] rounded-xl border border-border-default dark:border-[#334155] p-4 md:p-5">
    <div className="flex items-center justify-between mb-2">
      <h2 className="text-[#1F2937] dark:text-[#E5E7EB] text-[16px] font-medium font-['Inter'] leading-6 break-words">
        {title}
      </h2>
      <button
        onClick={onEdit}
        className="flex items-center gap-1.5 text-text-primary dark:text-[#E5E7EB] text-sm font-semibold font-['Inter'] hover:text-text-primary dark:hover:text-[#E5E7EB] transition-colors"
      >
        <img src={EditIcon} alt="Edit" className="w-[18px] h-[18px] opacity-60" />
        Edit
      </button>
    </div>
    <div className="w-full h-px bg-border-default dark:bg-[#334155] mb-3" />
    {children}
  </div>
);

const _Field: React.FC<{ label: string; value?: string | null }> = ({ label, value }) => {
  if (!value) return null;
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-text-secondary dark:text-[#94A3B8] text-xs font-['Inter']">{label}</span>
      <span className="text-text-primary dark:text-[#E5E7EB] text-xs font-medium font-['Inter']">{value}</span>
    </div>
  );
};

const _TagList: React.FC<{ label: string; items?: string[] }> = ({ label, items }) => {
  if (!items?.length) return null;
  return (
    <div className="flex flex-col gap-1">
      <span className="text-text-secondary dark:text-[#94A3B8] text-xs font-['Inter']">{label}</span>
      <div className="flex flex-wrap gap-1.5">
        {items.map((item) => (
          <span key={item} className="px-2 py-0.5 rounded-full bg-bg-muted dark:bg-[#1E293B] text-text-primary dark:text-[#E5E7EB] text-xs font-['Inter'] border border-border-default dark:border-[#334155]">
            {item}
          </span>
        ))}
      </div>
    </div>
  );
};

export const ReviewAndPublish: React.FC<ReviewAndPublishProps> = ({
  agentState,
  agentId: _agentId,
  agentResponse: _agentResponse,
  onNavigateTo,
  publishError,
}) => {
  const selectedModel = MODEL_OPTIONS.find(m => m.value === agentState.intelligenceModel);
  const knowledgeFiles = agentState.knowledgeFiles?.filter(f => f.status === 'success') ?? [];

  return (
    <div className="w-full h-full overflow-y-auto px-1 py-4 bg-[var(--color-bg-canvas)]">
      <div className="w-full px-2 flex flex-col gap-3">

        {/* Publish error banner */}
        {publishError && (
          <div className="flex items-start gap-2.5 px-3.5 py-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800">
            <svg className="flex-shrink-0 mt-0.5 w-4 h-4 text-red-500 dark:text-red-400" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
            </svg>
            <p className="text-red-700 dark:text-red-300 text-xs font-['Inter'] leading-relaxed">{publishError}</p>
          </div>
        )}

        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-col gap-0.5">
            <h1 className="text-text-primary dark:text-[#F8FAFC] text-base font-semibold font-['Inter']">
              Review & Publish
            </h1>
            <p className="text-text-secondary dark:text-[#94A3B8] text-xs font-['Inter']">
              Everything looks good? Hit publish to deploy your agent to the workspace.
            </p>
          </div>
          {/* Download Manifest — temporarily hidden
          <button
            type="button"
            onClick={() => downloadManifest(agentState, agentId, agentResponse)}
            className="flex-shrink-0 flex items-center gap-2 px-3 py-1.5 rounded-lg border border-border-default bg-white dark:bg-[#1E293B] text-text-primary dark:text-[#E5E7EB] text-xs font-medium hover:bg-bg-muted transition-colors"
          >
            <LuDownload size={13} />
            Download Manifest
          </button>
          */}
        </div>

        {/* Identity */}
        <SectionCard title="Identity" onEdit={() => onNavigateTo('identity')}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-bg-muted rounded-lg inline-flex justify-center items-center text-2xl flex-shrink-0">
              {agentState.agentIcon ? (
                agentState.agentIcon.endsWith('.svg') || agentState.agentIcon.includes('/images') ? (
                  <img src={agentState.agentIcon.startsWith('http') || agentState.agentIcon.startsWith(import.meta.env.BASE_URL || '/') ? agentState.agentIcon : getAssetUrl(agentState.agentIcon.replace(/^\/+/, ''))} alt="" aria-hidden="true" className="w-6 h-6 object-contain" />
                ) : (
                  <span>{agentState.agentIcon}</span>
                )
              ) : (
                <img src={BotIcon} alt={agentState.agentName} className="w-6 h-6 object-contain" />
              )}
            </div>
            <div className="flex flex-col gap-0.5 min-w-0">
              <span className="text-text-primary dark:text-[#E5E7EB] text-sm font-semibold font-['Inter'] truncate">
                {agentState.agentName || '—'}
              </span>
              <span className="text-text-secondary dark:text-[#94A3B8] text-xs font-['Inter'] line-clamp-2">
                {agentState.agentDescription || '—'}
              </span>
            </div>
          </div>
        </SectionCard>

        {/* Identity & Access */}
        <SectionCard title="Identity & Access" onEdit={() => onNavigateTo('identity')}>
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              <_Field
                label="Agent Type"
                value={(agentState.agentType ?? DEFAULT_AGENT_TYPE)
                  .replace(/^./, (c) => c.toUpperCase())}
              />
              <_Field label="Owner" value={agentState.owner || 'You'} />
              <_Field label="Team" value={agentState.team || '—'} />
              <_Field
                label="Expires On"
                value={
                  agentState.expiresAt
                    ? new Date(agentState.expiresAt).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })
                    : 'Never'
                }
              />
            </div>
            <_TagList
              label="Permissions"
              items={(agentState.permissions ?? []).map(
                (p) => PERMISSION_LABELS[p] ?? p,
              )}
            />
            {!(agentState.permissions ?? []).length && (
              <span className="text-text-secondary dark:text-[#94A3B8] text-xs font-['Inter']">
                No permissions granted — agent will use the default policy for its type.
              </span>
            )}
          </div>
        </SectionCard>

        {/* Instructions */}
        <SectionCard title="Instructions" onEdit={() => onNavigateTo('instructions')}>
          <div className="flex flex-col gap-1">
            <span className="text-text-primary dark:text-[#E5E7EB] text-xs font-semibold font-['Inter']">
              {agentState.instruction_template || 'Custom Template'}
            </span>
            <span className="text-text-secondary dark:text-[#94A3B8] text-xs font-['Inter'] line-clamp-3">
              {agentState.instructions || '—'}
            </span>
          </div>
        </SectionCard>

        {/* Intelligence Model */}
        <SectionCard title="Intelligence Model" onEdit={() => onNavigateTo('intelligence')}>
          <div className="flex items-center justify-between gap-3">
            <div className="flex flex-col gap-0.5">
              <span className="text-text-primary dark:text-[#E5E7EB] text-xs font-semibold font-['Inter']">
                {selectedModel?.label ?? agentState.intelligenceModel ?? '—'}
              </span>
              {selectedModel?.description && (
                <span className="text-text-secondary dark:text-[#94A3B8] text-xs font-['Inter']">
                  {selectedModel.description}
                </span>
              )}
            </div>
            {selectedModel?.recommended && (
              <span className="flex-shrink-0 inline-flex items-center gap-1 px-2 py-0.5 bg-white dark:bg-[#1E293B] rounded border border-border-default dark:border-[#334155]">
                <span className="w-1.5 h-1.5 bg-accent-teal rounded-full" />
                <span className="text-text-primary dark:text-[#E5E7EB] text-xs font-['Inter']">Recommended</span>
              </span>
            )}
          </div>
        </SectionCard>

        {/* Knowledge */}
        <SectionCard title="Knowledge" onEdit={() => onNavigateTo('knowledge')}>
          {knowledgeFiles.length > 0 ? (
            <div className="flex flex-col gap-1.5">
              {knowledgeFiles.map((kf) => (
                <div key={kf.id} className="flex items-center gap-2">
                  <LuFileText size={13} className="text-text-secondary flex-shrink-0" />
                  <span className="text-text-primary dark:text-[#E5E7EB] text-xs font-['Inter'] truncate">
                    {kf.file.name}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <span className="text-text-secondary dark:text-[#94A3B8] text-xs font-['Inter']">No knowledge files uploaded</span>
          )}
        </SectionCard>

        {/* Catalog Info — temporarily hidden
        <SectionCard title="Catalog Info" onEdit={() => onNavigateTo('catalog')}>
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              <Field label="Version" value={agentState.version} />
              <Field label="License" value={agentState.license} />
              <Field label="Publisher" value={agentState.publisher} />
              <Field label="Department" value={agentState.department} />
            </div>
            <TagList label="Domain" items={agentState.domain} />
            <TagList label="Capabilities" items={agentState.capabilities} />
            <TagList label="Integration" items={agentState.integration} />
            <TagList label="Audience" items={agentState.audience} />
            {(agentState.category ?? []).filter(c => c.name).length > 0 && (
              <div className="flex flex-col gap-1.5">
                <span className="text-text-secondary dark:text-[#94A3B8] text-xs font-['Inter']">Category</span>
                <div className="flex flex-col gap-1">
                  {(agentState.category ?? []).filter(c => c.name).map((cat, i) => (
                    <div key={i} className="flex items-start gap-2">
                      <span className="text-text-primary dark:text-[#E5E7EB] text-xs font-medium font-['Inter'] min-w-[80px]">{cat.name}:</span>
                      <span className="text-text-secondary dark:text-[#94A3B8] text-xs font-['Inter']">{cat.values.filter(Boolean).join(', ') || '—'}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {(agentState.usecases ?? []).filter(u => u.title).length > 0 && (
              <div className="flex flex-col gap-1.5">
                <span className="text-text-secondary dark:text-[#94A3B8] text-xs font-['Inter']">Use Cases</span>
                <div className="flex flex-col gap-1">
                  {(agentState.usecases ?? []).filter(u => u.title).map((uc, i) => (
                    <div key={i} className="flex flex-col gap-0.5">
                      <span className="text-text-primary dark:text-[#E5E7EB] text-xs font-medium font-['Inter']">{uc.title}</span>
                      {uc.description && (
                        <span className="text-text-secondary dark:text-[#94A3B8] text-xs font-['Inter'] line-clamp-2">{uc.description}</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
            {agentState.catalogMetaData?.tagsAndkeywords && (
              <Field label="Tags & Keywords" value={agentState.catalogMetaData.tagsAndkeywords} />
            )}
            {agentState.catalogMetaData?.ownerContact && (
              <Field label="Owner Contact" value={agentState.catalogMetaData.ownerContact} />
            )}
            {agentState.catalogMetaData?.supportChannel && (
              <Field label="Support Channel" value={agentState.catalogMetaData.supportChannel} />
            )}
          </div>
        </SectionCard>
        */}

        {/* ROI & Value — temporarily hidden
        <SectionCard title="ROI & Value" onEdit={() => onNavigateTo('roi')}>
          <div className="flex flex-col gap-3">
            {agentState.roiBusinessOutcomes?.expectedBusinessOutcome && (
              <Field label="Expected Business Outcome" value={agentState.roiBusinessOutcomes.expectedBusinessOutcome} />
            )}
            {agentState.roiBusinessOutcomes?.problemBeingSolved && (
              <Field label="Problem Being Solved" value={agentState.roiBusinessOutcomes.problemBeingSolved} />
            )}
            {agentState.roiPricing?.pricingModel && (
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                <Field label="Pricing Model" value={agentState.roiPricing.pricingModel} />
                <Field label="Price Per Run" value={agentState.roiPricing.pricePerRun} />
                <Field label="Time Saved / Run" value={agentState.roiPricing.timeSavedPerRun} />
                <Field label="Est. Runs / Month" value={agentState.roiPricing.estimatedRunsPerMonth} />
                <Field label="Est. Monthly Price" value={agentState.roiPricing.estimatedMonthlyPrice} />
              </div>
            )}
            {agentState.roiImpactSummary && (
              <Field label="ROI Impact Summary" value={agentState.roiImpactSummary} />
            )}
            {(agentState.roiErrorReduction || agentState.roiPaybackPeriod) && (
              <div className="grid grid-cols-2 gap-3">
                <Field label="Error Reduction" value={agentState.roiErrorReduction} />
                <Field label="Payback Period" value={agentState.roiPaybackPeriod} />
              </div>
            )}
            {(agentState.performanceStats ?? []).length > 0 && (
              <div className="flex flex-col gap-1.5">
                <span className="text-text-secondary dark:text-[#94A3B8] text-xs font-['Inter']">Performance Stats</span>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                  {(agentState.performanceStats ?? []).map((stat, i) => (
                    <div key={i} className="flex flex-col gap-0.5 px-2.5 py-1.5 rounded-lg bg-bg-muted dark:bg-[#1E293B] border border-border-default dark:border-[#334155]">
                      <span className="text-text-secondary dark:text-[#94A3B8] text-xs font-['Inter']">{stat.label}</span>
                      <span className="text-text-primary dark:text-[#E5E7EB] text-sm font-semibold font-['Inter']">{stat.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {!agentState.roiBusinessOutcomes?.expectedBusinessOutcome &&
             !agentState.roiPricing?.pricingModel &&
             !agentState.roiImpactSummary &&
             !(agentState.performanceStats ?? []).length && (
              <span className="text-text-secondary dark:text-[#94A3B8] text-xs font-['Inter']">No ROI data provided</span>
            )}
          </div>
        </SectionCard>
        */}

      </div>
    </div>
  );
};

export default ReviewAndPublish;
