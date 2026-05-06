import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { getAccessToken, getCurrentUser } from '../auth/authUtils';
import type { CollabConnectionStatus, CollabParticipant } from '../collaboration/types';
import { getCollabWsBaseUrl } from '../config/runtime';
import { IndexeddbPersistence } from 'y-indexeddb';
import { WebsocketProvider } from 'y-websocket';
import * as Y from 'yjs';

function normalizeSocketToken(value: string): string {
  return value.replace(/^Bearer\s+/i, '').trim();
}

function colorFromId(userId: string): string {
  let hash = 0;
  for (let index = 0; index < userId.length; index += 1) {
    hash = ((hash << 5) - hash + userId.charCodeAt(index)) | 0;
  }
  const hue = Math.abs(hash) % 360;
  return `hsl(${hue} 70% 45%)`;
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let index = 0; index < bytes.length; index += 1) {
    binary += String.fromCharCode(bytes[index]);
  }
  return btoa(binary);
}

function indexToLineColumn(content: string, index: number): { line: number; column: number } {
  const safeIndex = Math.max(0, Math.min(index, content.length));
  let line = 1;
  let column = 1;

  for (let i = 0; i < safeIndex; i += 1) {
    if (content[i] === '\n') {
      line += 1;
      column = 1;
    } else {
      column += 1;
    }
  }

  return { line, column };
}

function resolveRelativePositionIndex(yDoc: Y.Doc, position: unknown): number | undefined {
  if (!position || typeof position !== 'object') return undefined;
  const absolutePosition = Y.createAbsolutePositionFromRelativePosition(
    position as Y.RelativePosition,
    yDoc
  );
  if (!absolutePosition) return undefined;
  return absolutePosition.index;
}

function escapeCssText(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, ' ');
}

function initialsFromName(value: string): string {
  const parts = value
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2);

  if (parts.length === 0) return 'U';
  return parts.map((part) => part[0]?.toUpperCase() ?? '').join('');
}

export interface UseVisualizationCollaborationOptions {
  stepId: string;
  enabled: boolean;
  initialContent?: string;
}

export interface UseVisualizationCollaborationResult {
  isRealtimeActive: boolean;
  connectionStatus: CollabConnectionStatus;
  participants: CollabParticipant[];
  yText: Y.Text | null;
  provider: WebsocketProvider | null;
  getSerializedState: () => string | undefined;
}

export function useVisualizationCollaboration(
  options: UseVisualizationCollaborationOptions
): UseVisualizationCollaborationResult {
  const { stepId, enabled, initialContent = '' } = options;

  const [connectionStatus, setConnectionStatus] = useState<CollabConnectionStatus>('disconnected');
  const [participants, setParticipants] = useState<CollabParticipant[]>([]);

  const yDocRef = useRef<Y.Doc | null>(null);
  const yTextRef = useRef<Y.Text | null>(null);
  const providerRef = useRef<WebsocketProvider | null>(null);
  const indexedDbRef = useRef<IndexeddbPersistence | null>(null);
  const hasSeededInitialContentRef = useRef(false);
  const remoteSelectionStyleRef = useRef<HTMLStyleElement | null>(null);

  const roomName = useMemo(() => `visualization:${stepId}`, [stepId]);

  useEffect(() => {
    if (!enabled || !stepId) {
      setConnectionStatus('disconnected');
      setParticipants([]);
      return;
    }

    const token = getAccessToken();
    const wsBaseUrl = getCollabWsBaseUrl();
    if (!token || !wsBaseUrl) {
      setConnectionStatus('disconnected');
      setParticipants([]);
      return;
    }

    const normalizedToken = normalizeSocketToken(token);
    const currentUser = getCurrentUser();

    const yDoc = new Y.Doc();
    const yText = yDoc.getText('content');

    const indexedDb = new IndexeddbPersistence(roomName, yDoc);
    const provider = new WebsocketProvider(wsBaseUrl, roomName, yDoc, {
      connect: true,
      params: { token: normalizedToken },
      resyncInterval: 15_000,
    });

    yDocRef.current = yDoc;
    yTextRef.current = yText;
    providerRef.current = provider;
    indexedDbRef.current = indexedDb;

    setConnectionStatus('connecting');

    const handleStatus = (event: { status: 'connecting' | 'connected' | 'disconnected' }) => {
      if (event.status === 'connected') {
        setConnectionStatus('connected');
      } else if (event.status === 'connecting') {
        setConnectionStatus('connecting');
      } else {
        setConnectionStatus('disconnected');
      }
    };
    console.log('@@@@@Webssocket provider', provider);

    const awareness = provider.awareness;
    const localUserId = currentUser?.id || 'anonymous';
    awareness.setLocalStateField('user', {
      userId: localUserId,
      userName: currentUser?.name || 'User',
      color: colorFromId(localUserId),
      avatarUrl: null,
    });

    const styleEl = document.createElement('style');
    styleEl.setAttribute('data-collab-room', roomName);
    document.head.appendChild(styleEl);
    remoteSelectionStyleRef.current = styleEl;

    const updateRemoteSelectionStyles = () => {
      const styleNode = remoteSelectionStyleRef.current;
      if (!styleNode) return;

      let css = `
@keyframes collabPulse {
  0%, 100% {
    transform: translateY(-100%) scale(1);
    opacity: 1;
  }
  50% {
    transform: translateY(-100%) scale(1.03);
    opacity: 0.92;
  }
}

.yRemoteSelection {
  border-radius: 4px;
  box-shadow: inset 0 -1px 0 rgba(255, 255, 255, 0.08);
}
.yRemoteSelectionHead {
  position: relative;
}
`;

      awareness.getStates().forEach((state: unknown, clientId: number) => {
        if (clientId === awareness.clientID) return;

        const typedState = state as { user?: Record<string, unknown> };
        const userName =
          typeof typedState.user?.userName === 'string'
            ? typedState.user.userName
            : `User ${clientId}`;
        const userColor =
          typeof typedState.user?.color === 'string'
            ? typedState.user.color
            : colorFromId(String(clientId));
        const safeUserName = escapeCssText(userName);
        const safeInitials = escapeCssText(initialsFromName(userName));

        css += `
.yRemoteSelection-${clientId} {
  background-color: color-mix(in srgb, ${userColor} 22%, transparent);
}
.yRemoteSelectionHead-${clientId} {
  border-left: 2px solid ${userColor};
  margin-left: -1px;
  padding-left: 2px;
}
.yRemoteSelectionHead-${clientId}::after {
  content: '${safeInitials}';
  position: absolute;
  left: 0;
  top: -1.5em;
  transform: translateY(-100%);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 28px;
  height: 28px;
  padding: 0 8px;
  border-radius: 4px;
  background: ${userColor};
  color: #fff;
  font-size: 12px;
  font-weight: 700;
  line-height: 1;
  white-space: nowrap;
  pointer-events: auto;
  z-index: 8;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.25);
  animation: collabPulse 1.8s ease-in-out infinite;
  border: none;
  cursor: default;
}

.yRemoteSelectionHead-${clientId}:hover::after {
  content: '${safeUserName}';
  min-width: auto;
  max-width: 280px;
  padding: 6px 10px;
  font-size: 12px;
  font-weight: 600;
  border-radius: 6px;
  animation: none;
  box-shadow: 0 8px 16px rgba(0, 0, 0, 0.3);
}
`;
      });

      styleNode.textContent = css;
    };

    const updateParticipants = () => {
      const participantsByUserId = new Map<string, CollabParticipant>();
      const content = yText.toString();

      awareness.getStates().forEach((state: unknown, clientId: number) => {
        if (clientId === awareness.clientID) return;

        const typedState = state as {
          user?: Record<string, unknown>;
          selection?: {
            anchor?: unknown;
            head?: unknown;
          };
          cursor?: {
            anchor?: unknown;
            head?: unknown;
          };
        };

        const user = typedState.user;
        if (!user) return;

        const userId = typeof user.userId === 'string' ? user.userId : '';
        const userName = typeof user.userName === 'string' ? user.userName : 'User';
        const color = typeof user.color === 'string' ? user.color : colorFromId(userId || userName);
        const avatarUrl = typeof user.avatarUrl === 'string' ? user.avatarUrl : undefined;

        const selectionAnchor = typedState.selection?.anchor;
        const selectionHead = typedState.selection?.head;
        const cursorAnchor = typedState.cursor?.anchor;
        const cursorHead = typedState.cursor?.head;

        const anchorIndex = resolveRelativePositionIndex(
          yDoc,
          selectionAnchor ?? cursorAnchor
        );
        const headIndex = resolveRelativePositionIndex(
          yDoc,
          selectionHead ?? cursorHead
        );
        const caretIndex = typeof headIndex === 'number' ? headIndex : anchorIndex;

        const cursorLocation =
          typeof caretIndex === 'number' ? indexToLineColumn(content, caretIndex) : undefined;

        const hasSelection =
          typeof anchorIndex === 'number' &&
          typeof headIndex === 'number' &&
          anchorIndex !== headIndex;

        if (!userId && !userName) return;

        const participant: CollabParticipant = {
          userId: userId || userName,
          userName,
          color,
          avatarUrl,
          cursorLine: cursorLocation?.line,
          cursorColumn: cursorLocation?.column,
          hasSelection,
        };

        const participantKey = participant.userId;
        const existing = participantsByUserId.get(participantKey);
        if (!existing) {
          participantsByUserId.set(participantKey, participant);
          return;
        }

        const existingHasCursor =
          typeof existing.cursorLine === 'number' && typeof existing.cursorColumn === 'number';
        const nextHasCursor =
          typeof participant.cursorLine === 'number' && typeof participant.cursorColumn === 'number';

        if (!existingHasCursor && nextHasCursor) {
          participantsByUserId.set(participantKey, participant);
          return;
        }

        if (nextHasCursor && participant.hasSelection && !existing.hasSelection) {
          participantsByUserId.set(participantKey, participant);
        }
      });

      setParticipants(Array.from(participantsByUserId.values()));
      updateRemoteSelectionStyles();
    };

    const handleSync = (isSynced: boolean) => {
      if (!isSynced || hasSeededInitialContentRef.current) return;
      if (yText.length > 0 || initialContent.trim().length === 0) {
        hasSeededInitialContentRef.current = true;
        return;
      }

      yDoc.transact(() => {
        yText.insert(0, initialContent);
      });
      hasSeededInitialContentRef.current = true;
    };

    provider.on('status', handleStatus);
    provider.on('sync', handleSync);
    awareness.on('change', updateParticipants);
    updateParticipants();

    return () => {
      awareness.off('change', updateParticipants);
      provider.off('status', handleStatus);
      provider.off('sync', handleSync);
      provider.destroy();
      indexedDb.destroy();
      yDoc.destroy();

      if (remoteSelectionStyleRef.current) {
        remoteSelectionStyleRef.current.remove();
        remoteSelectionStyleRef.current = null;
      }

      providerRef.current = null;
      indexedDbRef.current = null;
      yDocRef.current = null;
      yTextRef.current = null;
      hasSeededInitialContentRef.current = false;
      setConnectionStatus('disconnected');
      setParticipants([]);
    };
  }, [enabled, roomName, stepId]);

  const getSerializedState = useCallback((): string | undefined => {
    const yDoc = yDocRef.current;
    if (!yDoc) return undefined;
    const update = Y.encodeStateAsUpdate(yDoc);
    return uint8ArrayToBase64(update);
  }, []);

  return {
    isRealtimeActive: enabled,
    connectionStatus,
    participants,
    yText: yTextRef.current,
    provider: providerRef.current,
    getSerializedState,
  };
}
