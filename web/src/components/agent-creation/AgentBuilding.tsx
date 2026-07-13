import React from 'react';
import { Trans, useTranslation } from 'react-i18next';

interface AgentBuildingProps {
  agentName?: string;
}

export const AgentBuilding: React.FC<AgentBuildingProps> = ({
  agentName,
}) => {
  const { t } = useTranslation('agentCreation');
  const displayName = agentName || t('building?.defaultAgentName');

  return (
    <div className="w-full min-h-screen flex items-center justify-center bg-bg-canvas dark:bg-[#111827] px-4 py-8">
      <div className="flex flex-col items-center justify-center max-w-md w-full gap-6 -translate-y-12 md:-translate-y-16">
        {/* Loading Spinner */}
        <div className="relative w-16 h-16 md:w-20 md:h-20">
          <div className="absolute inset-0 rounded-full border-4 border-accent-teal/20 dark:border-accent-teal/10" />
          <div
            className="absolute inset-0 rounded-full border-4 border-transparent border-t-accent-teal"
            style={{
              animation: 'spin 1s linear infinite',
            }}
          />
        </div>

        {/* Message */}
        <div className="text-center space-y-3">
          <h2 className="text-text-primary dark:text-[#F8FAFC] text-xl md:text-2xl font-semibold font-['Inter']">
            {t('building?.title')}
          </h2>
          <p className="text-text-secondary dark:text-[#9CA3AF] text-sm md:text-base font-normal font-['Inter']">
            <Trans
              i18nKey="building?.preparing"
              ns="agentCreation"
              values={{ agentName: displayName }}
              components={{
                bold: <span className="font-medium text-text-primary dark:text-[#E5E7EB]" />,
              }}
            />
          </p>
          <p className="text-text-secondary dark:text-[#94A3B8] text-xs md:text-sm font-normal font-['Inter']">
            {t('building?.duration')}
          </p>
        </div>

        <style>{`
          @keyframes spin {
            to {
              transform: rotate(360deg);
            }
          }
        `}</style>
      </div>
    </div>
  );
};

export default AgentBuilding;
