import React from 'react';
import { useNavigate } from 'react-router-dom';
import IconSvg from '../../icons/Icon.svg';

interface AgentPublishedProps {
  onOpenAgent?: () => void;
  onCreateAnother?: () => void;
  agentName?: string;
}

export const AgentPublished: React.FC<AgentPublishedProps> = ({
  onOpenAgent: _onOpenAgent,
  onCreateAnother,
  agentName: _agentName = 'Agent'
}) => {
  const navigate = useNavigate();

  const handleCreateAnother = () => {
    if (onCreateAnother) {
      onCreateAnother();
    } else {
      navigate('/agents/create');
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

        {/* Buttons */}
        <div className="flex flex-col gap-3 w-full">
          {/* Secondary Button */}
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
