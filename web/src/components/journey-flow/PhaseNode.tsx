import type { NodeProps } from '@xyflow/react';
import React, { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import AppTooltip from '../AppTooltip';

import type { PhaseNodeData } from '../../utils/journeyFlowToReactFlow';

/** Convert phase accent color to a light background tint (hex + alpha). */
function getPhaseBackgroundColor(hex: string | undefined): string {
  if (!hex) return 'var(--color-bg-elevated)';
  const h = hex.startsWith('#') ? hex.slice(1) : hex;
  if (h.length === 6) return `${hex}28`; // ~15% opacity
  return hex;
}

/**
 * Phase group node: container with colored dot and editable title (Figma style).
 * Uses phase color for the header dot and a light tint for the whole column background.
 */
const PhaseNode: React.FC<NodeProps> = ({ data: dataProp }) => {
  const { t } = useTranslation('journey');
  const data = dataProp as PhaseNodeData & {
    onPhaseTitleChange?: (phaseId: string, title: string) => void;
  };
  const backgroundColor = useMemo(() => getPhaseBackgroundColor(data.color), [data.color]);
  const phaseNum = data.phaseIndex ?? data.order ?? 0;
  const [isEditing, setIsEditing] = useState(false);
  const displayTitle = data.phaseName ?? data.title ?? '';
  const [editValue, setEditValue] = useState(displayTitle);
  const onPhaseTitleChange = data.onPhaseTitleChange;

  const startEditing = useCallback(() => {
    if (!onPhaseTitleChange) return;
    setEditValue(displayTitle);
    setIsEditing(true);
  }, [onPhaseTitleChange, displayTitle]);

  const commitEdit = useCallback(() => {
    setIsEditing(false);
    const trimmed = editValue.trim();
    if (trimmed && trimmed !== displayTitle && data.id && onPhaseTitleChange) {
      onPhaseTitleChange(data.id, trimmed);
    }
  }, [editValue, displayTitle, data.id, onPhaseTitleChange]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        commitEdit();
      }
      if (e.key === 'Escape') {
        setEditValue(displayTitle);
        setIsEditing(false);
      }
    },
    [commitEdit, displayTitle]
  );

  return (
    <div className="journey-flow-phase-node" style={{ backgroundColor }}>
      <div className="journey-flow-phase-node__header">
        <div className="journey-flow-phase-node__label-row">
          <span className="journey-flow-phase-node__label">{t('phase?.label', { num: phaseNum })}</span>
        </div>
        {isEditing ? (
          <input
            type="text"
            className="journey-flow-phase-node__title-input nodrag"
            value={editValue}
            onChange={(e) => setEditValue(e.target.value)}
            onBlur={commitEdit}
            onKeyDown={handleKeyDown}
            autoFocus
            aria-label={t('phase?.titleAria')}
          />
        ) : (
          <AppTooltip content={displayTitle || undefined} multiline>
            <span
              className="journey-flow-phase-node__title"
              onClick={startEditing}
              onKeyDown={(e) => e.key === 'Enter' && startEditing()}
              role="button"
              tabIndex={0}
              aria-label={t('phase?.titleEditableAria', { title: displayTitle })}
            >
              {displayTitle}
            </span>
          </AppTooltip>
        )}
      </div>
      <div className="journey-flow-phase-node__body" />
    </div>
  );
};

export default PhaseNode;
