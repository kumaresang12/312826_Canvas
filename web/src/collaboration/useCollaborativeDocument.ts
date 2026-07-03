/**
 * useCollaborativeDocument
 *
 * Simplified hook for manual-save document editing via the visualization API.
 *
 * What it does:
 *  1. Loads the current visualization (markdown) for the given step_id.
 *  2. Manages local editing state (content and version).
 *  3. Provides a manual `save()` function that PUTs to the visualization endpoint.
 *  4. Tracks connection and save status for the UI.
 *
 * NO real-time sync: Changes are only persisted when save() is called explicitly.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import type { VisualizationApiResponse } from '../api/session-api';
import {
  useGetMarkdownVisualizationByStepId,
  useSaveVisualization,
} from '../api/session-api';
import type {
  CollabConnectionStatus,
  CollabSaveStatus,
  CollaborativeDocumentState,
} from './types';

function extractDocumentState(
  response: VisualizationApiResponse | null | undefined
): { content: string; version: number } | null {
  if (!response || typeof response !== 'object') return null;

  const data = response.data as Record<string, unknown> | undefined;
  const markdownContent =
    (data?.visualization_output as string) ||
    (data?.content as string) ||
    (data?.markdown as string) ||
    '';

  return {
    content: typeof markdownContent === 'string' ? markdownContent : '',
    version: typeof response.version === 'number' ? response.version : 0,
  };
}

export interface UseCollaborativeDocumentOptions {
  /** step_id (UUID of the step) */
  docId: string;
  /** Initial markdown seeded from the visualization API response */
  initialContent?: string;
  /** Journey ID for PUT payload */
  journeyId?: string;
  /** Message ID for PUT payload lineage */
  messageId?: string;
  /** Optional callback to provide serialized CRDT state on save */
  getDocState?: () => string | undefined;
  /** Whether each save should be sent as final_submit=true */
  finalSubmitOnSave?: boolean;
}

export interface UseCollaborativeDocumentReturn extends CollaborativeDocumentState {
  /**
   * Update local content (called by editor changes).
   */
  setLocalContent: (content: string) => void;
  /** Current local version number (increments after each save) */
  currentVersion: number;
  /** True when local content differs from the last loaded/saved content */
  hasUnsavedChanges: boolean;
  /** Revert editor content back to last loaded/saved value */
  discardChanges: (contentOverride?: string) => void;
  /** Refresh current document state from backend and return the resolved content */
  refreshFromBackend: () => Promise<string | null>;
  /** Fetch latest persisted content/version without mutating local editor state */
  peekLatestPersistedState: () => Promise<{ content: string; version: number } | null>;
  /** Apply a persisted snapshot to local baseline (content + version) */
  applyPersistedSnapshot: (content: string, version?: number) => void;
  /** Last persisted content from backend/save */
  lastSavedContent: string;
}

export function useCollaborativeDocument(
  options: UseCollaborativeDocumentOptions
): UseCollaborativeDocumentReturn {
  const {
    docId,
    initialContent = '',
    journeyId,
    messageId,
    getDocState,
    finalSubmitOnSave = false,
  } = options;
  const getMarkdownVisualizationByStepId = useGetMarkdownVisualizationByStepId();
  const saveVisualization = useSaveVisualization();

  // ── State ─────────────────────────────────────────────────────────────────
  const [content, setContent] = useState<string>(initialContent);
  const [lastSavedContent, setLastSavedContent] = useState<string>(initialContent);
  const [currentVersion, setCurrentVersion] = useState<number>(0);
  const [connectionStatus, setConnectionStatus] = useState<CollabConnectionStatus>('disconnected');
  const [saveStatus, setSaveStatus] = useState<CollabSaveStatus>('idle');

  // Track if we've loaded initial content from backend
  const initialLoadRef = useRef(false);

  // ── Load initial content on mount ─────────────────────────────────────────
  useEffect(() => {
    // Parent already loaded markdown via useStepVisualization — use it directly.
    if (initialContent && initialContent.trim().length > 0) {
      setContent(initialContent);
      setLastSavedContent(initialContent);
      setCurrentVersion(0);
      setConnectionStatus('connected');
      return;
    }

    const resolvedJourneyId = journeyId?.trim();
    if (!docId || !resolvedJourneyId) {
      return;
    }

    if (initialLoadRef.current) return;
    initialLoadRef.current = true;

    setConnectionStatus('connecting');

    getMarkdownVisualizationByStepId(docId, resolvedJourneyId)
      .then((doc) => {
        const resolvedDoc = extractDocumentState(doc);
        if (!resolvedDoc) {
          // No existing visualization; use provided initialContent
          setContent(initialContent);
          setLastSavedContent(initialContent);
          setCurrentVersion(0);
        } else {
          // Found existing visualization; load its content and version
          setContent(resolvedDoc.content);
          setLastSavedContent(resolvedDoc.content);
          setCurrentVersion(resolvedDoc.version);
        }
        setConnectionStatus('connected');
      })
      .catch((error) => {
        console.error('Failed to load document:', error);
        // Fall back to initialContent on error
        setContent(initialContent);
        setLastSavedContent(initialContent);
        setCurrentVersion(0);
        setConnectionStatus('error');
      });

    // Reset on docId change
    return () => {
      if (docId) {
        initialLoadRef.current = false;
      }
    };
  }, [docId, journeyId, getMarkdownVisualizationByStepId, initialContent]);

  // ── Manual save to backend ────────────────────────────────────────────────
  const save = useCallback(async (contentOverride?: string, docStateOverride?: string) => {
    const contentToSave = typeof contentOverride === 'string' ? contentOverride : content;
    const docState = docStateOverride ?? getDocState?.();

    setSaveStatus('saving');

    try {
      const result = await saveVisualization(docId, {
        content: contentToSave,
        version: currentVersion,
        journey_id: journeyId ?? null,
        message_id: messageId ?? null,
        doc_state: docState ?? null,
        final_submit: finalSubmitOnSave === true ? true : undefined,
      });

      // Update version after successful save
      setCurrentVersion(result.version ?? currentVersion + 1);
      setLastSavedContent(contentToSave);
      setContent(contentToSave);

      setSaveStatus('saved');

      // Reset to idle after a brief success indicator
      window.setTimeout(() => setSaveStatus('idle'), 2500);
      return true;
    } catch (error) {
      console.error('Failed to save document:', error);
      setSaveStatus('error');
      window.setTimeout(() => setSaveStatus('idle'), 5000);
      return false;
    }
  }, [
    content,
    currentVersion,
    docId,
    finalSubmitOnSave,
    getDocState,
    journeyId,
    messageId,
    saveVisualization,
  ]);

  // ── Simple content update for editor changes ──────────────────────────────
  const setLocalContent = useCallback((newContent: string) => {
    setContent(newContent);
  }, []);

  const discardChanges = useCallback((contentOverride?: string) => {
    const targetContent =
      typeof contentOverride === 'string' ? contentOverride : lastSavedContent;
    setContent(targetContent);
    if (typeof contentOverride === 'string') {
      setLastSavedContent(targetContent);
    }
  }, [lastSavedContent]);

  const applyPersistedSnapshot = useCallback((snapshotContent: string, version?: number) => {
    setContent(snapshotContent);
    setLastSavedContent(snapshotContent);
    if (typeof version === 'number') {
      setCurrentVersion(version);
    }
    setConnectionStatus('connected');
  }, []);

  const peekLatestPersistedState = useCallback(async (): Promise<{ content: string; version: number } | null> => {
    const resolvedJourneyId = journeyId?.trim();
    if (!resolvedJourneyId) {
      return null;
    }

    try {
      const doc = await getMarkdownVisualizationByStepId(docId, resolvedJourneyId);
      const resolvedDoc = extractDocumentState(doc);
      return {
        content: resolvedDoc?.content ?? initialContent,
        version: resolvedDoc?.version ?? 0,
      };
    } catch (error) {
      console.error('Failed to read latest persisted document:', error);
      return null;
    }
  }, [docId, journeyId, getMarkdownVisualizationByStepId, initialContent]);

  const refreshFromBackend = useCallback(async (): Promise<string | null> => {
    const latest = await peekLatestPersistedState();
    if (!latest) {
      console.error('Failed to refresh document: latest persisted state unavailable');
      return null;
    }

    applyPersistedSnapshot(latest.content, latest.version);
    return latest.content;
  }, [applyPersistedSnapshot, peekLatestPersistedState]);

  const hasUnsavedChanges = content !== lastSavedContent;

  return {
    content,
    participants: [], // No real-time presence tracking without WebSocket
    connectionStatus,
    saveStatus,
    save,
    disconnect: () => {
      setConnectionStatus('disconnected');
    },
    setLocalContent,
    currentVersion,
    hasUnsavedChanges,
    discardChanges,
    refreshFromBackend,
    peekLatestPersistedState,
    applyPersistedSnapshot,
    lastSavedContent,
  };
}
