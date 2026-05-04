import React, { useState } from 'react';
import IconSvg from '../../icons/Icon.svg';
import { LuCopy, LuCheck } from 'react-icons/lu';

interface AgentPublishedProps {
  onCreateAnother?: () => void;
  agentName?: string;
  deployUrl?: string;
  testResult?: { query: string; response: string; passed: boolean };
}

export const AgentPublished: React.FC<AgentPublishedProps> = ({
  onCreateAnother,
  agentName: _agentName = 'Agent',
  deployUrl,
  testResult,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCreateAnother = () => {
    onCreateAnother?.();
  };

  const handleCopyUrl = async () => {
    if (deployUrl) {
      await navigator.clipboard.writeText(deployUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="w-full min-h-screen flex items-center justify-center bg-bg-canvas dark:bg-[#111827] px-4 py-8 md:py-12">
      <div className="flex flex-col items-center justify-center max-w-sm w-full gap-6 md:gap-8 -translate-y-12 md:-translate-y-16">
        {/* Icon Circle with Gradient Background */}
        <div className="relative">
          <div className="w-20 h-20 md:w-24 md:h-24 rounded-full flex items-center justify-center shadow-lg" style={{ background: 'linear-gradient(135deg, #46AFB8, #D9A439)' }}>
            <img src={IconSvg} alt="Success" className="w-10 h-10 md:w-12 md:h-12" />
          </div>
        </div>

        {/* Heading */}
        <div className="text-center space-y-2">
          <div className="text-center justify-start text-text-primary text-3xl font-medium font-['Inter'] leading-9 tracking-tight">Agent Published! 🎉</div>
          <p className="w-full max-w-[26rem] text-center justify-start text-text-secondary dark:text-[#9CA3AF] text-sm md:text-base font-normal font-['Inter'] leading-6 px-2 md:px-0">
            <span className="block whitespace-nowrap">Your agent is now live and ready to use. Start using it or</span>
            <span className="block">create another one.</span>
          </p>
        </div>

        {/* Endpoint URL Card */}
        {deployUrl && (
          <div className="w-full rounded-lg border border-border-default dark:border-[#334155] bg-white dark:bg-[#1E293B] px-4 py-4 text-left">
            <p className="mb-2 text-xs font-medium text-text-secondary dark:text-[#94A3B8]">
              🔗 Lambda Function Endpoint
            </p>
            <div className="flex items-center gap-2">
              <code className="flex-1 text-xs text-text-primary dark:text-[#E5E7EB] bg-gray-50 dark:bg-[#0F172A] px-3 py-2 rounded border border-border-default dark:border-[#334155] overflow-x-auto">
                {deployUrl}
              </code>
              <button
                type="button"
                onClick={handleCopyUrl}
                className="flex-shrink-0 p-2 hover:bg-gray-100 dark:hover:bg-[#334155] rounded transition-colors"
                title={copied ? 'Copied!' : 'Copy endpoint URL'}
              >
                {copied ? (
                  <LuCheck size={16} className="text-green-500" />
                ) : (
                  <LuCopy size={16} className="text-text-secondary dark:text-[#94A3B8]" />
                )}
              </button>
            </div>
            <p className="mt-2 text-xs text-text-secondary dark:text-[#94A3B8]">
              Use this URL to invoke the agent directly without Canvas authentication.
            </p>
          </div>
        )}

        {/* Test result card */}
        {testResult?.passed && (
          <div className="w-full rounded-lg border border-border-default dark:border-[#334155] bg-white dark:bg-[#1E293B] px-4 py-3 text-left">
            <p className="mb-1 text-xs font-medium" style={{ color: "#46AFB8" }}>
              Test passed ✓
            </p>
            <p className="text-xs text-text-secondary dark:text-[#94A3B8]">"{testResult.query}"</p>
            {testResult.response && (
              <p className="mt-1 line-clamp-2 text-xs text-text-primary dark:text-[#E5E7EB]">
                {testResult.response}
              </p>
            )}
          </div>
        )}

        {/* Buttons */}
        <div className="flex flex-col gap-3 w-full">
          <button
            type="button"
            className="w-full h-12 rounded-[10px] flex items-center justify-center text-center text-white text-base font-medium font-['Inter'] leading-6 transition-all duration-200 hover:opacity-90"
            style={{ background: 'linear-gradient(135deg, #46AFB8, #D9A439)' }}
          >
            Open Agent
          </button>
          <button
            onClick={handleCreateAnother}
            className="w-full h-12 relative rounded-[10px] outline outline-1 outline-offset-[-1px] outline-accent-teal flex items-center justify-center text-center text-text-primary dark:text-[#E5E7EB] text-base font-medium font-['Inter'] leading-6 hover:bg-accent-teal/10 dark:hover:bg-white/5 transition-all duration-200 active:scale-95"
          >
            Create Another Agent
          </button>
        </div>
      </div>
    </div>
  );
};

export default AgentPublished;
