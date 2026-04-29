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

    const awareness = provider.awareness;
    const localUserId = currentUser?.id || 'anonymous';
    awareness.setLocalStateField('user', {
      userId: localUserId,
      userName: currentUser?.name || 'User',
      color: colorFromId(localUserId),
      avatarUrl: null,
    });

    const updateParticipants = () => {
      const nextParticipants: CollabParticipant[] = [];
      awareness.getStates().forEach((state: unknown) => {
        const user = (state as { user?: Record<string, unknown> }).user;
        if (!user) return;

        const userId = typeof user.userId === 'string' ? user.userId : '';
        const userName = typeof user.userName === 'string' ? user.userName : 'User';
        const color = typeof user.color === 'string' ? user.color : colorFromId(userId || userName);
        const avatarUrl = typeof user.avatarUrl === 'string' ? user.avatarUrl : undefined;

        if (!userId && !userName) return;

        nextParticipants.push({
          userId: userId || userName,
          userName,
          color,
          avatarUrl,
        });
      });
      setParticipants(nextParticipants);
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

      providerRef.current = null;
      indexedDbRef.current = null;
      yDocRef.current = null;
      yTextRef.current = null;
      hasSeededInitialContentRef.current = false;
      setConnectionStatus('disconnected');
      setParticipants([]);
    };
  }, [enabled, initialContent, roomName, stepId]);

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
