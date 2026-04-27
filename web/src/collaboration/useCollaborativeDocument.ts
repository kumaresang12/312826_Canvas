/**
 * useCollaborativeDocument
 *
 * The central hook for CRDT-based real-time document editing.
 *
 * What it does:
 *  1. Creates a `Y.Doc` (yjs) for the given doc_id (= step_uuid).
 *  2. Loads the initial document state via REST.
 *  3. Connects to the backend WebSocket (/ws/documents/{doc_id}).
 *  4. Applies incoming binary Yjs state/update frames to the Y.Doc.
 *  5. Broadcasts local Y.Doc changes back to the server.
 *  6. Tracks presence (collaborator list) from JSON presence frames.
 *  7. Provides a manual `save()` function.
 *  8. Returns a `bindMonaco(editor, monaco)` async helper that wires the Y.Text
 *     to a Monaco editor instance using `y-monaco` (loaded dynamically).
 *
 * Usage:
 *   const collab = useCollaborativeDocument({ docId: step.stepUuid!, token });
 *   // In Monaco onMount: await collab.bindMonaco(editor, monaco);
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import * as Y from 'yjs';
import type * as Monaco from 'monaco-editor';

import { getAccessToken } from '../auth/authUtils';
import { loadDocument, saveDocument } from './collaborativeDocumentApi';
import { useDocumentCollabSocket } from './useDocumentCollabSocket';
import type {
  CollabConnectionStatus,
  CollabJsonMessage,
  CollabParticipant,
  CollabSaveStatus,
  CollaborativeDocumentState,
} from './types';

// ─── Text field name inside the Y.Doc ────────────────────────────────────────
const YTEXT_FIELD = 'content';

export interface UseCollaborativeDocumentOptions {
  /** doc_id = step_uuid */
  docId: string;
  /** Initial markdown seeded from the visualization API (used only when backend
   *  returns no document, i.e. first open). Falls back to '' if absent. */
  initialContent?: string;
}

export interface UseCollaborativeDocumentReturn extends CollaborativeDocumentState {
  /**
   * Bind a Monaco editor instance to the shared Yjs text.
   * Call this inside the Monaco `onMount` callback.
   * Returns a promise that resolves to a cleanup function — call it when unmounting the editor.
   */
  bindMonaco: (
    editor: Monaco.editor.IStandaloneCodeEditor,
    monacoInstance: typeof Monaco
  ) => Promise<() => void>;
  /** The underlying Y.Doc (exposed for advanced use cases) */
  ydoc: Y.Doc;
}

export function useCollaborativeDocument(
  options: UseCollaborativeDocumentOptions
): UseCollaborativeDocumentReturn {
  const { docId, initialContent = '' } = options;

  // ── Auth ──────────────────────────────────────────────────────────────────
  const token = getAccessToken();

  // ── Yjs document (stable across renders for a given docId) ───────────────
  const ydocRef = useRef<Y.Doc>(new Y.Doc());

  // ── State ─────────────────────────────────────────────────────────────────
  const [content, setContent] = useState<string>(initialContent);
  const [participants, setParticipants] = useState<CollabParticipant[]>([]);
  const [saveStatus, setSaveStatus] = useState<CollabSaveStatus>('idle');

  // ── When docId changes, recreate the Y.Doc ────────────────────────────────
  useEffect(() => {
    const oldDoc = ydocRef.current;
    oldDoc.destroy();

    const newDoc = new Y.Doc();
    ydocRef.current = newDoc;

    // Seed with initialContent so the editor has something to show while WS connects.
    const yText = newDoc.getText(YTEXT_FIELD);
    if (initialContent) {
      newDoc.transact(() => {
        yText.delete(0, yText.length);
        yText.insert(0, initialContent);
      });
    }

    setContent(initialContent);
    setParticipants([]);
    setSaveStatus('idle');

    // Load persisted content from backend and apply as initial state.
    if (token) {
      loadDocument(docId, token)
        .then((doc) => {
          if (!doc) return;
          newDoc.transact(() => {
            const t = newDoc.getText(YTEXT_FIELD);
            t.delete(0, t.length);
            t.insert(0, doc.content);
          });
          setContent(doc.content);
        })
        .catch(() => {
          // Backend doc not found or error — keep initial content, WS will sync.
        });
    }

    // Mirror Y.Text changes into React state for non-Monaco consumers.
    const yText2 = newDoc.getText(YTEXT_FIELD);
    const observer = () => setContent(yText2.toString());
    yText2.observe(observer);

    return () => {
      yText2.unobserve(observer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docId]);

  // ── WebSocket callbacks ───────────────────────────────────────────────────
  const handleBinaryMessage = useCallback((data: ArrayBuffer) => {
    const update = new Uint8Array(data);
    Y.applyUpdate(ydocRef.current, update);
  }, []);

  const handleJsonMessage = useCallback((message: CollabJsonMessage) => {
    if (message.type === 'presence') {
      setParticipants(message.users);
    }
  }, []);

  // ── WebSocket transport ───────────────────────────────────────────────────
  const { connectionStatus, sendBinary, sendJson, disconnect } = useDocumentCollabSocket({
    docId,
    token: token ?? '',
    onBinaryMessage: handleBinaryMessage,
    onJsonMessage: handleJsonMessage,
  });

  // ── Broadcast local Yjs updates to the server ────────────────────────────
  useEffect(() => {
    const ydoc = ydocRef.current;

    const onUpdate = (update: Uint8Array) => {
      sendBinary(update);
    };

    ydoc.on('update', onUpdate);
    return () => {
      ydoc.off('update', onUpdate);
    };
  }, [docId, sendBinary]);

  // ── Monaco binding helper ─────────────────────────────────────────────────
  const bindMonaco = useCallback(
    async (
      editor: Monaco.editor.IStandaloneCodeEditor,
      monacoInstance: typeof Monaco
    ): Promise<() => void> => {
      const ydoc = ydocRef.current;
      const yText = ydoc.getText(YTEXT_FIELD);
      const monacoModel = editor.getModel();
      if (!monacoModel) return () => undefined;

      try {
        // Dynamically import y-monaco to avoid Vite pre-bundling issues
        const { MonacoBinding } = await import('y-monaco');
        const binding = new MonacoBinding(
          yText,
          monacoModel,
          new Set([editor]),
          // Awareness can be added later for cursor presence
          undefined
        );

        return () => {
          binding.destroy();
        };
      } catch (error) {
        console.error('Failed to bind Monaco to Yjs:', error);
        // Even if binding fails, editor will still work as standalone
        return () => undefined;
      }
    },
    // docId change is handled by recreating the Y.Doc in the effect above;
    // the caller should re-call bindMonaco after the editor remounts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [docId]
  );

  // ── Manual save ───────────────────────────────────────────────────────────
  const save = useCallback(async () => {
    if (!token) {
      setSaveStatus('error');
      return;
    }

    setSaveStatus('saving');
    try {
      const currentContent = ydocRef.current.getText(YTEXT_FIELD).toString();
      await saveDocument(docId, currentContent, token);
      setSaveStatus('saved');

      // Notify collaborators of the save
      sendJson({ type: 'system', event: 'save_triggered' });

      // Reset to idle after a brief success indicator
      window.setTimeout(() => setSaveStatus('idle'), 3000);
    } catch {
      setSaveStatus('error');
      window.setTimeout(() => setSaveStatus('idle'), 5000);
    }
  }, [docId, token, sendJson]);

  return {
    content,
    participants,
    connectionStatus: connectionStatus as CollabConnectionStatus,
    saveStatus,
    save,
    disconnect,
    bindMonaco,
    ydoc: ydocRef.current,
  };
}
