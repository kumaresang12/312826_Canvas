import React, { useEffect, useRef, useState } from 'react';

import type { CollabParticipant } from '../collaboration/types';

export interface CollaboratorCursorsProps {
  participants: CollabParticipant[];
  maxVisible?: number;
  onParticipantSelect?: (participant: CollabParticipant) => void;
}

function initials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2);

  if (parts.length === 0) return 'U';
  return parts.map((part) => part[0]?.toUpperCase() ?? '').join('');
}

const avatarStyle: React.CSSProperties = {
  width: 20,
  height: 20,
  borderRadius: '9999px',
  border: '1px solid var(--color-bg-card)',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  fontSize: 10,
  fontWeight: 600,
  color: '#fff',
  marginLeft: -6,
};

function formatPosition(participant: CollabParticipant): string {
  if (
    typeof participant.cursorLine !== 'number' ||
    typeof participant.cursorColumn !== 'number'
  ) {
    return 'Position syncing...';
  }

  const base = `L${participant.cursorLine}:C${participant.cursorColumn}`;
  return participant.hasSelection ? `${base} (selecting)` : base;
}

const CollaboratorCursors: React.FC<CollaboratorCursorsProps> = ({
  participants,
  maxVisible = 4,
  onParticipantSelect,
}) => {
  const [isPanelOpen, setIsPanelOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (!containerRef.current) return;
      if (event.target instanceof Node && !containerRef.current.contains(event.target)) {
        setIsPanelOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, []);

  if (!participants.length) return null;

  const visible = participants.slice(0, maxVisible);
  const overflow = participants.length - visible.length;
  const positionSummary = participants
    .map((participant) => `${participant.userName}: ${formatPosition(participant)}`)
    .join(' • ');

  return (
    <div
      ref={containerRef}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        marginRight: 8,
        minWidth: 0,
        gap: 8,
        position: 'relative',
      }}
    >
      <button
        type="button"
        onClick={() => setIsPanelOpen((v) => !v)}
        aria-haspopup="dialog"
        aria-expanded={isPanelOpen}
        aria-label="Show collaborator positions"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          border: 'none',
          background: 'transparent',
          padding: 0,
          cursor: 'pointer',
        }}
      >
        {visible.map((participant, index) => (
          <span
            key={`${participant.userId}:${index}`}
            style={{ ...avatarStyle, backgroundColor: participant.color }}
            title={`${participant.userName} • ${formatPosition(participant)}`}
            aria-label={`${participant.userName} • ${formatPosition(participant)}`}
          >
            {initials(participant.userName)}
          </span>
        ))}
        {overflow > 0 ? (
          <span
            style={{
              ...avatarStyle,
              backgroundColor: 'var(--color-bg-muted)',
              color: 'var(--color-text-primary)',
              marginLeft: -6,
            }}
            title={`${overflow} more collaborators`}
            aria-label={`${overflow} more collaborators`}
          >
            +{overflow}
          </span>
        ) : null}
      </button>
      <span
        style={{
          fontSize: 11,
          color: 'var(--color-text-secondary)',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          maxWidth: 420,
        }}
        title={positionSummary}
      >
        {positionSummary}
      </span>
      {isPanelOpen ? (
        <div
          role="dialog"
          aria-label="Collaborator positions"
          style={{
            position: 'absolute',
            top: 28,
            left: 0,
            zIndex: 20,
            minWidth: 300,
            maxWidth: 420,
            maxHeight: 260,
            overflowY: 'auto',
            border: '1px solid var(--color-border-default)',
            background: 'var(--color-bg-card)',
            borderRadius: 8,
            boxShadow: '0 8px 24px rgba(0, 0, 0, 0.18)',
            padding: 8,
          }}
        >
          {participants.map((participant) => (
            <button
              key={participant.userId}
              type="button"
              onClick={() => {
                onParticipantSelect?.(participant);
                setIsPanelOpen(false);
              }}
              disabled={
                typeof participant.cursorLine !== 'number' ||
                typeof participant.cursorColumn !== 'number'
              }
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                padding: '6px 8px',
                borderRadius: 6,
                border: 'none',
                background: 'transparent',
                width: '100%',
                cursor:
                  typeof participant.cursorLine === 'number' &&
                  typeof participant.cursorColumn === 'number'
                    ? 'pointer'
                    : 'default',
                opacity:
                  typeof participant.cursorLine === 'number' &&
                  typeof participant.cursorColumn === 'number'
                    ? 1
                    : 0.8,
              }}
              title={`Jump to ${participant.userName}`}
            >
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                <span
                  aria-hidden
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: '50%',
                    backgroundColor: participant.color,
                    flexShrink: 0,
                  }}
                />
                <span
                  style={{
                    fontSize: 12,
                    color: 'var(--color-text-primary)',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                  title={participant.userName}
                >
                  {participant.userName}
                </span>
              </div>
              <span
                style={{
                  fontSize: 12,
                  color: 'var(--color-text-secondary)',
                  whiteSpace: 'nowrap',
                }}
              >
                {formatPosition(participant)}
              </span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
};

export default CollaboratorCursors;
