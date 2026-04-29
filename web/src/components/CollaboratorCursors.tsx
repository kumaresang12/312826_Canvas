import React from 'react';

import type { CollabParticipant } from '../collaboration/types';

export interface CollaboratorCursorsProps {
  participants: CollabParticipant[];
  maxVisible?: number;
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

const CollaboratorCursors: React.FC<CollaboratorCursorsProps> = ({ participants, maxVisible = 4 }) => {
  if (!participants.length) return null;

  const visible = participants.slice(0, maxVisible);
  const overflow = participants.length - visible.length;

  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', marginRight: 8 }}>
      {visible.map((participant, index) => (
        <span
          key={`${participant.userId}:${index}`}
          style={{ ...avatarStyle, backgroundColor: participant.color }}
          title={participant.userName}
          aria-label={participant.userName}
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
    </div>
  );
};

export default CollaboratorCursors;
