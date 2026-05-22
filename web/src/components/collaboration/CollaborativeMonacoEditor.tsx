/**
 * CollaborativeMonacoEditor
 *
 * A Monaco editor for editing markdown with manual save to the visualization API.
 * No real-time collaboration — changes are persisted only when Save is clicked.
 *
 * Features:
 *  - Clean markdown editing with Monaco
 *  - Manual Save button
 *  - Connection/save status indicator
 *  - Theme-aware styling (light/dark mode)
 */

import MonacoEditor, { loader } from '@monaco-editor/react';
import type * as Monaco from 'monaco-editor';
import * as monaco from 'monaco-editor';
import { MonacoBinding } from 'y-monaco';
import React, { useCallback, useMemo, useRef, useState } from 'react';

import { useCollaborativeDocument } from '../../collaboration/useCollaborativeDocument';
import type { CollabConnectionStatus, CollabParticipant, CollabSaveStatus } from '../../collaboration/types';
import CollaboratorCursors from '../CollaboratorCursors';
import { useVisualizationCollaboration } from '../../hooks/useVisualizationCollaboration';
import { useTheme } from '../../theme';

loader.config({ monaco });

// ─── Small inline styles (no external CSS dependency) ───────────────────────
const styles = {
  root: {
    display: 'flex',
    flexDirection: 'column' as const,
    height: '100%',
    background: 'var(--color-bg-card)',
    borderRadius: 'var(--radius-md)',
    overflow: 'hidden',
  },
  toolbar: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '6px 12px',
    background: 'var(--color-bg-muted)',
    borderBottom: '1px solid var(--color-border-default)',
    minHeight: '36px',
  },
  statusDot: (status: CollabConnectionStatus) => ({
    width: '8px',
    height: '8px',
    borderRadius: '50%',
    flexShrink: 0,
    background:
      status === 'connected'
        ? 'var(--color-success)'
        : status === 'connecting' || status === 'reconnecting'
          ? 'var(--color-warning)'
          : status === 'disconnected'
            ? 'var(--color-text-tertiary)'
            : 'var(--color-danger)',
  }),
  statusLabel: {
    fontSize: '11px',
    color: 'var(--color-text-secondary)',
    userSelect: 'none' as const,
  },
  presenceOverlay: {
    position: 'absolute' as const,
    top: 12,
    right: 12,
    zIndex: 10,
    maxWidth: 'calc(100% - 24px)',
    pointerEvents: 'none' as const,
  },
  presenceOverlayInner: {
    pointerEvents: 'auto' as const,
  },
  spacer: { flex: 1 },
  saveButton: (saveStatus: CollabSaveStatus) => ({
    padding: '3px 10px',
    borderRadius: 'var(--radius-sm)',
    border: 'none',
    cursor: saveStatus === 'saving' ? 'not-allowed' : 'pointer',
    fontSize: '12px',
    fontWeight: 600,
    background:
      saveStatus === 'saved'
        ? 'var(--color-success)'
        : saveStatus === 'error'
          ? 'var(--color-danger)'
          : 'var(--color-primary)',
    color: 'var(--color-text-inverse)',
    opacity: saveStatus === 'saving' ? 0.7 : 1,
    transition: 'background 0.2s',
  }),
  discardButton: {
    padding: '3px 10px',
    borderRadius: 'var(--radius-sm)',
    border: '1px solid var(--color-border-default)',
    cursor: 'pointer',
    fontSize: '12px',
    fontWeight: 600,
    background: 'transparent',
    color: 'var(--color-text-primary)',
  },
};

function statusLabel(status: CollabConnectionStatus): string {
  switch (status) {
    case 'connected': return 'Ready';
    case 'connecting': return 'Loading…';
    case 'reconnecting': return 'Reconnecting…';
    case 'disconnected': return 'Offline';
    case 'error': return 'Error';
  }
}

function saveLabel(s: CollabSaveStatus): string {
  switch (s) {
    case 'saving': return 'Saving…';
    case 'saved': return 'Saved ✓';
    case 'error': return 'Save failed';
    default: return 'Save';
  }
}

// ─── Component ────────────────────────────────────────────────────────────────

export interface CollaborativeMonacoEditorProps {
  /** step_uuid */
  docId: string;
  /** Initial markdown content (from visualization API, used as seed) */
  initialContent?: string;
  /** Journey ID for save payload */
  journeyId?: string;
  /** Message ID for save payload lineage */
  messageId?: string;
  /** Monaco language mode (default: 'markdown') */
  language?: string;
  /** Whether the editor is read-only (disables editing + save) */
  readOnly?: boolean;
  /** Callback fired whenever the editor content changes */
  onChange?: (value: string) => void;
  /** Callback fired whenever dirty state changes */
  onDirtyChange?: (isDirty: boolean) => void;
  /** Callback fired after successful save */
  onSaved?: (content: string) => void;
  className?: string;
  style?: React.CSSProperties;
  /** Enable WebSocket/Yjs realtime sync only when the API says edit_mode is collab. */
  enableRealtime?: boolean;
  /** Whether Save should mark visualization as final_submit. */
  finalSubmitOnSave?: boolean;
}

const CollaborativeMonacoEditor: React.FC<CollaborativeMonacoEditorProps> = ({
  docId,
  initialContent = '',
  journeyId,
  messageId,
  language = 'markdown',
  readOnly = false,
  onChange,
  onDirtyChange,
  onSaved,
  className,
  style,
  enableRealtime = false,
  finalSubmitOnSave = false,
}) => {
  const { mode } = useTheme();
  const realtimeEnabled = !readOnly && enableRealtime;
  const realtime = useVisualizationCollaboration({
    stepId: docId,
    enabled: realtimeEnabled,
    initialContent,
  });

  const collab = useCollaborativeDocument({ 
    docId, 
    initialContent,
    journeyId,
    messageId,
    getDocState: realtime.getSerializedState,
    finalSubmitOnSave,
  });
  const editorRef = useRef<Monaco.editor.IStandaloneCodeEditor | null>(null);
  const bindingRef = useRef<MonacoBinding | null>(null);
  const [editorRetryKey, setEditorRetryKey] = useState(0);

  const monacoTheme = mode === 'dark' ? 'vs-dark' : 'vs';

  const rootStyle = useMemo(
    () => ({
      ...styles.root,
      background: 'var(--color-bg-card)',
      border: '1px solid var(--color-border-default)',
    }),
    []
  );

  const toolbarStyle = useMemo(
    () => ({
      ...styles.toolbar,
      background: 'var(--color-bg-muted)',
      borderBottom: '1px solid var(--color-border-default)',
    }),
    []
  );

  const statusLabelStyle = useMemo(
    () => ({
      ...styles.statusLabel,
      color: 'var(--color-text-secondary)',
    }),
    []
  );

  const helperTextStyle = useMemo(
    () => ({
      fontSize: '12px',
      color: 'var(--color-text-secondary)',
      marginTop: '8px',
      textAlign: 'center' as const,
    }),
    []
  );

  const effectiveConnectionStatus = realtime.isRealtimeActive
    ? realtime.connectionStatus
    : collab.connectionStatus;
  const isRealtimeConnected =
    realtime.isRealtimeActive && realtime.connectionStatus === 'connected';

  // For solo editors (realtimeEnabled=false), show "Ready" instead of "Offline"
  const displayStatus = !realtimeEnabled && effectiveConnectionStatus === 'disconnected'
    ? 'connected'
    : effectiveConnectionStatus;

  const bindMonacoToYjs = useCallback(() => {
    const editor = editorRef.current;
    const model = editor?.getModel();

    if (!editor || !model || !isRealtimeConnected || !realtime.yText || !realtime.provider) {
      bindingRef.current?.destroy();
      bindingRef.current = null;
      return;
    }

    bindingRef.current?.destroy();
    bindingRef.current = new MonacoBinding(
      realtime.yText,
      model,
      new Set([editor]),
      realtime.provider.awareness
    );
  }, [isRealtimeConnected, realtime.provider, realtime.yText]);

  const handleEditorMount = useCallback(
    (editor: Monaco.editor.IStandaloneCodeEditor) => {
      editorRef.current = editor;
      editor.updateOptions({ readOnly });

      // For non-realtime mode, preload the last persisted content directly.
      // For realtime mode, let Yjs hydration populate the model to avoid flashing stale preview text.
      const model = editor.getModel();
      if (model && !realtimeEnabled && collab.content && model.getValue() !== collab.content) {
        editor.setValue(collab.content);
      }

      bindMonacoToYjs();
    },
    [readOnly, realtimeEnabled, collab.content, bindMonacoToYjs]
  );

  const handleEditorChange = useCallback(
    (value: string | undefined) => {
      if (value !== undefined) {
        collab.setLocalContent(value);
        onChange?.(value);
      }
    },
    [collab, onChange]
  );

  // Auto-retry if editor doesn't mount after timeout
  React.useEffect(() => {
    if (!editorRef.current) {
      const timeout = window.setTimeout(() => {
        if (!editorRef.current) {
          setEditorRetryKey((prev) => prev + 1);
        }
      }, 6000);
      return () => window.clearTimeout(timeout);
    }
  }, [editorRef, editorRetryKey]);

  // Update editor content from collab state (when loaded from backend)
  React.useEffect(() => {
    if (realtimeEnabled) {
      return;
    }

    if (editorRef.current && collab.content) {
      const model = editorRef.current.getModel();
      if (model && model.getValue() !== collab.content && !isRealtimeConnected) {
        editorRef.current.setValue(collab.content);
      }
    }
  }, [collab.content, isRealtimeConnected, realtimeEnabled]);

  React.useEffect(() => {
    bindMonacoToYjs();
    return () => {
      bindingRef.current?.destroy();
      bindingRef.current = null;
    };
  }, [bindMonacoToYjs]);

  React.useEffect(() => {
    onDirtyChange?.(collab.hasUnsavedChanges);
  }, [collab.hasUnsavedChanges, onDirtyChange]);

  const handleSave = useCallback(async () => {
    const currentContent = editorRef.current?.getValue() ?? collab.content;

    if (currentContent === collab.lastSavedContent) {
      collab.applyPersistedSnapshot(currentContent, collab.currentVersion);
      onSaved?.(currentContent);
      return;
    }

    const serializedState = realtime.isRealtimeActive
      ? realtime.getSerializedState(currentContent)
      : realtime.getSerializedState();

    const success = await collab.save(currentContent, serializedState);
    if (success) {
      onSaved?.(currentContent);
    }
  }, [collab, docId, onSaved, realtime]);

  // Discard logic intentionally kept commented out for now.
  // const handleDiscard = useCallback(async () => {
  //   let discardTarget = collab.lastSavedContent;
  //
  //   if (isRealtimeConnected && realtime.participants.length > 0) {
  //     const sharedContent = editorRef.current?.getValue() ?? collab.content;
  //     collab.discardChanges(sharedContent);
  //     return;
  //   }
  //
  //   if (isRealtimeConnected) {
  //     const refreshedContent = await collab.refreshFromBackend();
  //     if (typeof refreshedContent === 'string') {
  //       discardTarget = refreshedContent;
  //     }
  //   }
  //
  //   collab.discardChanges(discardTarget);
  //
  //   if (isRealtimeConnected && realtime.yText) {
  //     const yText = realtime.yText;
  //     yText.doc?.transact(() => {
  //       if (yText.length > 0) {
  //         yText.delete(0, yText.length);
  //       }
  //       if (discardTarget.length > 0) {
  //         yText.insert(0, discardTarget);
  //       }
  //     });
  //     return;
  //   }
  //
  //   const editor = editorRef.current;
  //   const model = editor?.getModel();
  //   if (editor && model && model.getValue() !== discardTarget) {
  //     editor.setValue(discardTarget);
  //   }
  // }, [collab, isRealtimeConnected, realtime.participants.length, realtime.yText]);

  const handleParticipantSelect = useCallback((participant: CollabParticipant) => {
    const editor = editorRef.current;
    const model = editor?.getModel();
    if (!editor || !model) return;
    if (
      typeof participant.cursorLine !== 'number' ||
      typeof participant.cursorColumn !== 'number'
    ) {
      return;
    }

    const line = Math.max(1, Math.min(participant.cursorLine, model.getLineCount()));
    const maxColumn = model.getLineMaxColumn(line);
    const column = Math.max(1, Math.min(participant.cursorColumn, maxColumn));

    editor.revealPositionInCenter({ lineNumber: line, column });
    editor.setPosition({ lineNumber: line, column });
    editor.focus();
  }, []);

  // Cleanup on unmount
  React.useEffect(() => {
    return () => {
      collab.disconnect();
    };
  }, [collab]);

  return (
    <div style={{ ...rootStyle, ...style }} className={className}>
      {/* ── Toolbar ─────────────────────────────────────────────────────── */}
      <div style={toolbarStyle}>
        {/* Connection/Status indicator - only show in collaborative mode */}
        {realtimeEnabled && (
          <>
            <span style={styles.statusDot(displayStatus)} aria-hidden />
            <span style={statusLabelStyle}>{statusLabel(displayStatus)}</span>
          </>
        )}

        <div style={styles.spacer} />

        {/* Save button */}
        {!readOnly && (
          <>
            {/* {collab.hasUnsavedChanges && (
              <button
                type="button"
                style={styles.discardButton}
                onClick={() => { void handleDiscard(); }}
                aria-label="Discard changes"
              >
                Discard
              </button>
            )} */}
            <button
              type="button"
              style={styles.saveButton(collab.saveStatus)}
              disabled={collab.saveStatus === 'saving'}
              onClick={() => { void handleSave(); }}
              aria-label="Save document"
            >
              {saveLabel(collab.saveStatus)}
            </button>
          </>
        )}
      </div>

      {/* ── Monaco Editor ───────────────────────────────────────────────── */}
      <div style={{ flex: 1, overflow: 'hidden', position: 'relative' }}>
        {realtime.isRealtimeActive ? (
          <div style={styles.presenceOverlay}>
            <div style={styles.presenceOverlayInner}>
              <CollaboratorCursors
                participants={realtime.participants}
                onParticipantSelect={handleParticipantSelect}
                compact
                panelAlignment="right"
              />
            </div>
          </div>
        ) : null}
        <MonacoEditor
          key={`${docId}:${editorRetryKey}`}
          defaultValue={realtimeEnabled ? '' : initialContent}
          height="100%"
          language={language}
          theme={monacoTheme}
          options={{
            readOnly,
            minimap: { enabled: false },
            wordWrap: 'on',
            lineNumbers: 'off',
            folding: false,
            scrollBeyondLastLine: false,
            fontSize: 14,
            tabSize: 2,
          }}
          loading={<div style={helperTextStyle}>Loading editor…</div>}
          onMount={handleEditorMount}
          onChange={handleEditorChange}
        />
      </div>
    </div>
  );
};

export default CollaborativeMonacoEditor;
