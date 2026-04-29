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

import { getAccessToken } from '../auth/authUtils';
import { loadDocument, saveDocument, type SaveDocumentPayload } from './collaborativeDocumentApi';
import type {
  CollabConnectionStatus,
  CollabParticipant,
  CollabSaveStatus,
  CollaborativeDocumentState,
} from './types';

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
  discardChanges: () => void;
}

export function useCollaborativeDocument(
  options: UseCollaborativeDocumentOptions
): UseCollaborativeDocumentReturn {
  const { docId, initialContent = '', journeyId, messageId, getDocState } = options;

  // ── Auth ──────────────────────────────────────────────────────────────────
  const token = getAccessToken();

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
    if (!token || initialLoadRef.current) return;
    initialLoadRef.current = true;

    setConnectionStatus('connecting');

    loadDocument(docId, token)
      .then((doc) => {
        if (!doc) {
          // No existing visualization; use provided initialContent
          setContent(initialContent);
          setLastSavedContent(initialContent);
          setCurrentVersion(0);
        } else {
          // Found existing visualization; load its content and version
          setContent(doc.content);
          setLastSavedContent(doc.content);
          setCurrentVersion(doc.version);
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
  }, [docId, token, initialContent]);

  // ── Manual save to backend ────────────────────────────────────────────────
  const save = useCallback(async (contentOverride?: string, docStateOverride?: string) => {
    if (!token) {
      setSaveStatus('error');
      console.error('No auth token available for save');
      return false;
    }

    const contentToSave = typeof contentOverride === 'string' ? contentOverride : content;
    const docState = docStateOverride ?? getDocState?.();

    setSaveStatus('saving');

    try {
      const payload: SaveDocumentPayload = {
        content: contentToSave,
        version: currentVersion,
        journeyId,
        messageId,
        docState,
      };

      const result = await saveDocument(docId, contentToSave, token, payload);

      // Update version after successful save
      setCurrentVersion(result.version);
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
  }, [content, currentVersion, docId, journeyId, messageId, token, getDocState]);

  // ── Simple content update for editor changes ──────────────────────────────
  const setLocalContent = useCallback((newContent: string) => {
    setContent(newContent);
  }, []);

  const discardChanges = useCallback(() => {
    setContent(lastSavedContent);
  }, [lastSavedContent]);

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
  };
}
