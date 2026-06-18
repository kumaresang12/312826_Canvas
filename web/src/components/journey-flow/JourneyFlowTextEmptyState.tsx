import React from 'react';
import { useTranslation } from 'react-i18next';

import { img } from '../../utils/assets';

import '../../styles/journey-flow-text-empty.scss';

const JOURNEY_HEXAGON_ICON = img('journey-hexagon.svg');
const JOURNEY_LOADER_BG = img('journey-loader-text.svg');

/**
 * Text-only empty state — shown when a new chat has no messages yet.
 * Restored to the original pre-Claude-loader visual design.
 */
const JourneyFlowTextEmptyState: React.FC = () => {
  const { t } = useTranslation('emptyState');

  return (
    <div
      className="journey-flow-view journey-flow-view--empty journey-flow-view--empty-text"
      data-state="empty"
      style={{ backgroundImage: `url(${JOURNEY_LOADER_BG})` }}
    >
      <div className="journey-flow-empty__content">
        <div className="journey-flow-empty__icon" aria-hidden>
          <img src={JOURNEY_HEXAGON_ICON} alt="" className="svg-icon" width={20} height={20} />
        </div>
        <h2 className="journey-flow-empty__title">{t('journey?.title')}</h2>
        <p className="journey-flow-empty__subtitle">{t('journey?.subtitle')}</p>
      </div>
    </div>
  );
};

export default JourneyFlowTextEmptyState;
