import { Handle, type NodeProps, Position } from '@xyflow/react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  MdCheckCircle,
  MdComputer,
  MdDirectionsRun,
  MdPlayCircleFilled,
  MdSearch,
  MdAdd,
  MdMoreVert,
  MdChevronRight,
} from 'react-icons/md';

import type { StepNodeData } from '../../utils/strategyFlowToReactFlow';

const STEP_MENU_OPTIONS = [
  { key: 'open', label: 'Open' },
  { key: 'move-to-phase', label: 'Move to Phase', hasChevron: true },
  { key: 'map-agent', label: 'Map Agent' },
  { key: 'execute', label: 'Execute' },
  { key: 'copy', label: 'Copy' },
  { key: 'duplicate', label: 'Duplicate' },
  { key: 'deactivate', label: 'Deactivate' },
  { key: 'delete', label: 'Delete' },
] as const;

/** Icon for linear index: 0=play, 1=search, 2=monitor, 3+=run (design). */
function StepIcon({ linearIndex = 0 }: { linearIndex?: number }) {
  const iconClass = 'strategy-flow-step-node__icon';
  if (linearIndex === 0) return <MdPlayCircleFilled className={iconClass} aria-hidden />;
  if (linearIndex === 1) return <MdSearch className={iconClass} aria-hidden />;
  if (linearIndex === 2) return <MdComputer className={iconClass} aria-hidden />;
  return <MdDirectionsRun className={iconClass} aria-hidden />;
}

/**
 * Step node for horizontal linear flow: icon in center, label below, green border,
 * first node D-shape, green checkmark at top-right. Handles left (target) / right (source).
 */
const StepNode: React.FC<NodeProps> = ({ data: dataProp, selected }) => {
  const data = dataProp as StepNodeData;
  const isFirst = data.isFirst === true;
  const linearIndex = data.linearIndex ?? 0;
  const status = data.status ?? 'completed';
  const showCheckmark = status === 'completed' || status === 'success';
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const closeMenu = useCallback(() => setMenuOpen(false), []);

  useEffect(() => {
    if (!selected) setMenuOpen(false);
  }, [selected]);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (menuRef.current && target && !menuRef.current.contains(target)) {
        closeMenu();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [menuOpen, closeMenu]);

  const handleMenuAction = useCallback(
    (key: string) => {
      const stepId = data.id;
      const handlers = data as StepNodeData & {
        onCopyStep?: (stepId: string) => void;
        onDuplicateStep?: (stepId: string) => void;
        onDeleteStep?: (stepId: string) => void;
      };
      setMenuOpen(false);
      if (key === 'copy' && stepId) handlers.onCopyStep?.(stepId);
      else if (key === 'duplicate' && stepId) handlers.onDuplicateStep?.(stepId);
      else if (key === 'delete' && stepId) handlers.onDeleteStep?.(stepId);
    },
    [data]
  );

  return (
    <div
      className={`strategy-flow-step-node strategy-flow-step-node--linear${isFirst ? ' strategy-flow-step-node--first' : ''}${menuOpen ? ' strategy-flow-step-node--menu-open' : ''}`}
      ref={menuRef}
    >
      <Handle
        type="target"
        position={Position.Left}
        id="left"
        className="strategy-flow-step-handle"
      />
      <div className="strategy-flow-step-node__box">
        {showCheckmark && (
          <MdCheckCircle className="strategy-flow-step-node__checkmark" aria-label="Completed" />
        )}
        {selected && (
          <button
            type="button"
            className="strategy-flow-step-node__menu-trigger nodrag"
            onClick={(e) => {
              e.stopPropagation();
              setMenuOpen((open) => !open);
            }}
            aria-label="Step actions"
            aria-expanded={menuOpen}
            aria-haspopup="true"
          >
            <MdMoreVert className="strategy-flow-step-node__menu-icon" aria-hidden />
          </button>
        )}
        <StepIcon linearIndex={linearIndex} />
      </div>
      <div className="strategy-flow-step-node__label-below">{data.title}</div>
      {menuOpen && (
        <div
          className="strategy-flow-step-node__dropdown nodrag"
          role="menu"
          onClick={(e) => e.stopPropagation()}
        >
          {STEP_MENU_OPTIONS.map((opt) => (
            <button
              key={opt.key}
              type="button"
              className="strategy-flow-step-node__dropdown-item"
              role="menuitem"
              onClick={() => handleMenuAction(opt.key)}
            >
              <span>{opt.label}</span>
              {opt.hasChevron && (
                <MdChevronRight className="strategy-flow-step-node__dropdown-chevron" aria-hidden />
              )}
            </button>
          ))}
        </div>
      )}
      {selected && (
        <button
          type="button"
          className="strategy-flow-step-node__add-below nodrag"
          onClick={(e) => {
            e.stopPropagation();
            (data as StepNodeData & { onAddStepBelow?: (stepId: string) => void }).onAddStepBelow?.(
              data.id
            );
          }}
          aria-label="Add step below"
        >
          <MdAdd className="strategy-flow-step-node__add-below-icon" aria-hidden />
        </button>
      )}
      <Handle
        type="source"
        position={Position.Right}
        id="right"
        className="strategy-flow-step-handle"
      />
    </div>
  );
};

export default StepNode;
