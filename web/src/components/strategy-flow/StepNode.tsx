import { Handle, type NodeProps, Position } from '@xyflow/react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MdAdd, MdAssignment, MdChevronRight, MdExpandMore, MdMoreVert } from 'react-icons/md';

import type { StepNodeData } from '../../utils/strategyFlowToReactFlow';

/**
 * Format step id as label: step-5 → "5", step-5-a → "5 A", step-5-a-01 → "5 A-01".
 */
function formatStepLabelFromId(stepId: string): string {
  if (!stepId || !stepId.startsWith('step-')) return stepId;
  const rest = stepId.slice(5);
  const parts = rest.split('-');
  if (parts.length === 0) return stepId;
  let out = parts[0];
  for (let i = 1; i < parts.length; i++) {
    const p = parts[i];
    if (/^[a-z]$/i.test(p)) out += ' ' + p.toUpperCase();
    else out += '-' + p;
  }
  return out;
}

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

/**
 * Step node: rounded rect with circle, label + title, document icon + count, optional expand, and 3-dot menu when selected.
 */
const StepNode: React.FC<NodeProps> = ({ data: dataProp, selected }) => {
  const data = dataProp as StepNodeData;
  const phaseColor = data.phaseColor ?? '#6b7280';
  const stepLabel = data.id ? `Step ${formatStepLabelFromId(data.id)}` : 'Step';
  const count = data.count != null ? String(data.count).padStart(2, '0') : null;
  const isExpandable = data.hasActions === true;
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const closeMenu = useCallback(() => setMenuOpen(false), []);

  // Close dropdown when node is no longer selected (e.g. user selected another node or clicked pane)
  useEffect(() => {
    if (!selected) setMenuOpen(false);
  }, [selected]);

  // Close dropdown when clicking outside the step node (trigger + dropdown container)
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
      // TODO: wire other handlers (open, move to phase, map agent, etc.)
    },
    [data]
  );

  return (
    <div
      className={`strategy-flow-step-node${menuOpen ? ' strategy-flow-step-node--menu-open' : ''}`}
      style={{ borderColor: phaseColor }}
      ref={menuRef}
    >
      <Handle type="target" position={Position.Top} id="top" className="strategy-flow-step-handle" />
      <div className="strategy-flow-step-node__content">
        <span
          className="strategy-flow-step-node__circle"
          style={{ backgroundColor: phaseColor }}
          aria-hidden
        />
        <div className="strategy-flow-step-node__text">
          <span className="strategy-flow-step-node__label">{stepLabel}</span>
          <span className="strategy-flow-step-node__title">{data.title}</span>
        </div>
        {count != null && (
          <div className="strategy-flow-step-node__count">
            <MdAssignment className="strategy-flow-step-node__count-icon" aria-hidden />
            <span>{count}</span>
          </div>
        )}
        {isExpandable && (
          <MdExpandMore
            className="strategy-flow-step-node__expand"
            aria-label="Expand"
            role="img"
          />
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
      </div>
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
      <Handle type="source" position={Position.Bottom} id="bottom" className="strategy-flow-step-handle" />
      {selected && (
        <button
          type="button"
          className="strategy-flow-step-node__add-below nodrag"
          onClick={(e) => {
            e.stopPropagation();
            (data as StepNodeData & { onAddStepBelow?: (stepId: string) => void }).onAddStepBelow?.(data.id);
          }}
          aria-label="Add step below"
        >
          <MdAdd className="strategy-flow-step-node__add-below-icon" aria-hidden />
        </button>
      )}
    </div>
  );
};

export default StepNode;
