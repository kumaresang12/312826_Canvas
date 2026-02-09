import type { NodeProps } from '@xyflow/react';
import React, { useCallback, useState } from 'react';

import type { PhaseNodeData } from '../../utils/strategyFlowToReactFlow';

/**
 * Phase group node: container with colored dot and editable title (Figma style).
 */
const PhaseNode: React.FC<NodeProps> = ({ data: dataProp }) => {
  const data = dataProp as PhaseNodeData & { onPhaseTitleChange?: (phaseId: string, title: string) => void };
  const color = data.color ?? '#6b7280';
  const phaseNum = data.phaseIndex ?? data.order ?? 0;
  const [isEditing, setIsEditing] = useState(false);
  const [editValue, setEditValue] = useState(data.title ?? '');

  const displayTitle = data.title ?? '';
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
    <div className="strategy-flow-phase-node">
      <div className="strategy-flow-phase-node__header">
        <div className="strategy-flow-phase-node__label-row">
          <span
            className="strategy-flow-phase-node__dot"
            style={{ backgroundColor: color }}
            aria-hidden
          />
          <span className="strategy-flow-phase-node__label">Phase {phaseNum}</span>
        </div>
        {isEditing ? (
          <input
            type="text"
            className="strategy-flow-phase-node__title-input nodrag"
            value={editValue}
            onChange={(e) => setEditValue(e.target.value)}
            onBlur={commitEdit}
            onKeyDown={handleKeyDown}
            autoFocus
            aria-label="Phase title"
          />
        ) : (
          <span
            className="strategy-flow-phase-node__title"
            onClick={startEditing}
            onKeyDown={(e) => e.key === 'Enter' && startEditing()}
            role="button"
            tabIndex={0}
            aria-label={`Phase title: ${displayTitle}. Click to edit.`}
          >
            {displayTitle}
          </span>
        )}
      </div>
      <div className="strategy-flow-phase-node__body" />
    </div>
  );
};

export default PhaseNode;
