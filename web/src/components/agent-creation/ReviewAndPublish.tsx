import React from 'react';
import { LuDownload } from 'react-icons/lu';
import EditIcon from '../../icons/edit.svg';
import BotIcon from '../../icons/bot.png';
import type { AgentCreationState } from './types';
import type { AgentStatusResponse } from '../../api/agent-api';
import { downloadManifest } from './generateManifest';

interface ReviewSection {
  onEdit?: () => void;
}

interface IdentityProps extends ReviewSection {
  name: string;
  description: string;
  icon?: string;
  iconSrc?: string;
}

interface InstructionsProps extends ReviewSection {
  templateName: string;
  instructionText: string;
}

interface IntelligenceModelProps extends ReviewSection {
  modelName: string;
  modelDescription: string;
  isRecommended?: boolean;
}

interface ReviewAndPublishProps {
  identity?: IdentityProps;
  instructions?: InstructionsProps;
  intelligenceModel?: IntelligenceModelProps;
  onPublish?: () => void;
  agentState?: AgentCreationState;
  agentId?: string;
  agentResponse?: AgentStatusResponse;
}

const SectionCard: React.FC<{
  title: string;
  onEdit?: () => void;
  children: React.ReactNode;
}> = ({ title, onEdit, children }) => (
  <div className="w-full bg-white dark:bg-[#111827] rounded-xl border border-border-default dark:border-[#334155] p-4 md:p-6">
    <div className="flex items-center justify-between mb-2">
      <h2 className="text-text-primary dark:text-[#E5E7EB] text-sm md:text-base font-medium font-['Inter'] leading-6">
        {title}
      </h2>
      {onEdit && (
        <button
          onClick={onEdit}
          className="flex items-center gap-1.5 text-text-primary dark:text-[#E5E7EB] text-sm font-medium font-['Inter'] leading-5 hover:opacity-80 transition-opacity"
        >
          <img src={EditIcon} alt="Edit" className="w-3.5 h-3.5" />
          Edit
        </button>
      )}
      {!onEdit && (
        <span className="flex items-center gap-1.5 text-text-primary dark:text-[#E5E7EB] text-sm font-medium font-['Inter'] leading-5">
          <img src={EditIcon} alt="Edit" className="w-4 h-4" />
          Edit
        </span>
      )}
    </div>
    <div className="w-full h-px bg-border-default dark:bg-[#334155] mb-4" />
    {children}
  </div>
);

export const ReviewAndPublish: React.FC<ReviewAndPublishProps> = ({
  identity,
  instructions,
  intelligenceModel,
  onPublish: _onPublish,
  agentState,
  agentId,
  agentResponse,
}) => {
  return (
    <div className="w-full h-full overflow-y-auto px-1 py-6 md:px-1 md:py-1 bg-[#F6F9F8] dark:bg-[#0F172A]">
      <div className="w-full px-2 flex flex-col gap-2 md:gap-4">
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="text-text-primary dark:text-[#F8FAFC] text-base md:text-lg font-medium font-['Inter']">
              Review & Publish
            </h1>
            <p className="text-text-secondary dark:text-[#94A3B8] text-xs md:text-sm font-normal font-['Inter']">
              Everything looks good? Hit publish to deploy your agent to the workspace.
            </p>
          </div>
          {agentState && (
            <button
              type="button"
              onClick={() => downloadManifest(agentState, agentId, agentResponse)}
              className="flex-shrink-0 flex items-center gap-2 px-3 py-2 rounded-lg border border-border-default bg-white dark:bg-[#1E293B] text-text-primary dark:text-[#E5E7EB] text-xs font-medium hover:bg-bg-muted transition-colors"
            >
              <LuDownload size={14} />
              Download Manifest
            </button>
          )}
        </div>

        {/* Identity Section */}
        {identity && (
          <SectionCard title="Identity" onEdit={identity.onEdit}>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 md:w-12 md:h-12 bg-bg-muted rounded-lg inline-flex justify-center items-center text-2xl">
                {identity.icon ? (
                  <span>{identity.icon}</span>
                ) : identity.iconSrc ? (
                  <img src={identity.iconSrc} alt={identity.name} className="w-6 h-6 md:w-7 md:h-7 object-contain" />
                ) : (
                  <img src={BotIcon} alt={identity.name} className="w-6 h-6 md:w-7 md:h-7 object-contain" />
                )}
              </div>
              <div className="flex flex-col gap-0.5 min-w-0">
                <span className="text-text-primary dark:text-[#E5E7EB] text-xs md:text-sm font-medium font-['Inter'] leading-6 truncate">
                  {identity.name}
                </span>
                <span className="text-text-secondary dark:text-[#94A3B8] text-xs md:text-sm font-normal font-['Inter'] leading-5 line-clamp-2">
                  {identity.description}
                </span>
              </div>
            </div>
          </SectionCard>
        )}

        {/* Instructions Section */}
        {instructions && (
          <SectionCard title="Instructions" onEdit={instructions.onEdit}>
            <div className="flex flex-col gap-1">
              <span className="text-text-primary dark:text-[#E5E7EB] text-xs md:text-sm font-medium font-['Inter'] leading-6">
                {instructions.templateName}
              </span>
              <span className="text-text-secondary dark:text-[#94A3B8] text-xs md:text-sm font-normal font-['Inter'] leading-5 line-clamp-2">
                {instructions.instructionText}
              </span>
            </div>
          </SectionCard>
        )}

        {/* Intelligence Model Section */}
        {intelligenceModel && (
          <SectionCard title="Intelligence Model" onEdit={intelligenceModel.onEdit}>
            <div className="flex items-start justify-between gap-3">
              <div className="flex flex-col gap-1 min-w-0">
                <span className="text-text-primary dark:text-[#E5E7EB] text-xs md:text-sm font-medium font-['Inter'] leading-6">
                  {intelligenceModel.modelName}
                </span>
                {intelligenceModel.modelDescription && (
                  <span className="text-text-secondary dark:text-[#94A3B8] text-xs md:text-sm font-normal font-['Inter'] leading-5">
                    {intelligenceModel.modelDescription}
                  </span>
                )}
              </div>
              {intelligenceModel.isRecommended && (
                <span className="flex-shrink-0 inline-flex items-center gap-1 px-2.5 py-1 bg-white dark:bg-[#1E293B] rounded border border-border-default dark:border-[#334155] whitespace-nowrap">
                  <span className="w-1.5 h-1.5 bg-accent-teal rounded-full" />
                  <span className="text-text-primary dark:text-[#E5E7EB] text-xs font-normal font-['Inter'] leading-4">Recommended</span>
                </span>
              )}
            </div>
          </SectionCard>
        )}
      </div>
    </div>
  );
};

export default ReviewAndPublish;
