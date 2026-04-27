/**
 * CollaborativeMonacoEditor
 *
 * A Monaco editor wired to a Yjs CRDT document via `useCollaborativeDocument`.
 * Supports:
 *  - Real-time collaborative editing (multiple users)
 *  - Manual save via Save button
 *  - Participant/collaborator avatars in the toolbar
 *  - Connection status indicator
 *  - Fallback read-only mode when collab is disabled or WebSocket unavailable
 */

import MonacoEditor from '@monaco-editor/react';
import type * as Monaco from 'monaco-editor';
import React, { useCallback, useRef } from 'react';

import { useCollaborativeDocument } from '../../collaboration/useCollaborativeDocument';
import type { CollabConnectionStatus, CollabSaveStatus } from '../../collaboration/types';

// ─── Small inline styles (no external CSS dependency) ───────────────────────
const styles = {
  root: {
    display: 'flex',
    flexDirection: 'column' as const,
    height: '100%',
    background: '#1e1e1e',
    borderRadius: '6px',
    overflow: 'hidden',
  },
  toolbar: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '6px 12px',
    background: '#252526',
    borderBottom: '1px solid #3e3e42',
    minHeight: '36px',
  },
  statusDot: (status: CollabConnectionStatus) => ({
    width: '8px',
    height: '8px',
    borderRadius: '50%',
    flexShrink: 0,
    background:
      status === 'connected'
        ? '#22c55e'
        : status === 'connecting' || status === 'reconnecting'
          ? '#f59e0b'
          : '#ef4444',
  }),
  statusLabel: {
    fontSize: '11px',
    color: '#9ca3af',
    userSelect: 'none' as const,
  },
  spacer: { flex: 1 },
  avatar: (color: string) => ({
    width: '22px',
    height: '22px',
    borderRadius: '50%',
    background: color,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '10px',
    fontWeight: 700,
    color: '#fff',
    flexShrink: 0,
    marginLeft: '-4px',
    border: '2px solid #252526',
    title: '',
  }),
  saveButton: (saveStatus: CollabSaveStatus) => ({
    padding: '3px 10px',
    borderRadius: '4px',
    border: 'none',
    cursor: saveStatus === 'saving' ? 'not-allowed' : 'pointer',
    fontSize: '12px',
    fontWeight: 600,
    background:
      saveStatus === 'saved'
        ? '#22c55e'
        : saveStatus === 'error'
          ? '#ef4444'
          : '#3b82f6',
    color: '#fff',
    opacity: saveStatus === 'saving' ? 0.7 : 1,
    transition: 'background 0.2s',
  }),
};

function statusLabel(status: CollabConnectionStatus): string {
  switch (status) {
    case 'connected': return 'Live';
    case 'connecting': return 'Connecting…';
    case 'reconnecting': return 'Reconnecting…';
    case 'disconnected': return 'Offline';
    case 'error': return 'Connection error';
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
  /** doc_id = step_uuid */
  docId: string;
  /** Initial markdown content (from visualization API, used as seed) */
  initialContent?: string;
  /** Monaco language mode (default: 'markdown') */
  language?: string;
  /** Whether the editor is read-only (disables editing + save) */
  readOnly?: boolean;
  /** Callback fired whenever the shared content changes */
  onChange?: (value: string) => void;
  className?: string;
  style?: React.CSSProperties;
}

const CollaborativeMonacoEditor: React.FC<CollaborativeMonacoEditorProps> = ({
  docId,
  initialContent = '',
  language = 'markdown',
  readOnly = false,
  onChange,
  className,
  style,
}) => {
  const collab = useCollaborativeDocument({ docId, initialContent });
  const cleanupBindingRef = useRef<(() => void) | null>(null);

  const handleEditorMount = useCallback(
    (editor: Monaco.editor.IStandaloneCodeEditor, monaco: typeof Monaco) => {
      // Destroy any previous binding before creating a new one.
      if (cleanupBindingRef.current) {
        cleanupBindingRef.current();
        cleanupBindingRef.current = null;
      }

      editor.updateOptions({ readOnly });

      // Bind Monaco to Yjs asynchronously
      collab.bindMonaco(editor, monaco).then((cleanup) => {
        cleanupBindingRef.current = cleanup;
      }).catch((error) => {
        console.error('Failed to bind Monaco:', error);
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [docId, readOnly]
  );

  // Mirror Yjs text changes to the onChange prop.
  React.useEffect(() => {
    if (onChange) {
      onChange(collab.content);
    }
  }, [collab.content, onChange]);

  // Cleanup binding on unmount.
  React.useEffect(() => {
    return () => {
      cleanupBindingRef.current?.();
      collab.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div style={{ ...styles.root, ...style }} className={className}>
      {/* ── Toolbar ─────────────────────────────────────────────────────── */}
      <div style={styles.toolbar}>
        {/* Connection indicator */}
        <span style={styles.statusDot(collab.connectionStatus)} aria-hidden />
        <span style={styles.statusLabel}>{statusLabel(collab.connectionStatus)}</span>

        {/* Collaborator avatars */}
        {collab.participants.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', marginLeft: '8px' }}>
            {collab.participants.slice(0, 6).map((p) => (
              <span
                key={p.userId}
                style={styles.avatar(p.color)}
                title={p.userName}
                aria-label={p.userName}
              >
                {p.userName.charAt(0).toUpperCase()}
              </span>
            ))}
            {collab.participants.length > 6 && (
              <span style={{ fontSize: '11px', color: '#9ca3af', marginLeft: '6px' }}>
                +{collab.participants.length - 6}
              </span>
            )}
          </div>
        )}

        <div style={styles.spacer} />

        {/* Save button (only in edit mode) */}
        {!readOnly && (
          <button
            type="button"
            style={styles.saveButton(collab.saveStatus)}
            disabled={collab.saveStatus === 'saving'}
            onClick={() => { void collab.save(); }}
            aria-label="Save document"
          >
            {saveLabel(collab.saveStatus)}
          </button>
        )}
      </div>

      {/* ── Monaco Editor ───────────────────────────────────────────────── */}
      <div style={{ flex: 1, overflow: 'hidden' }}>
        <MonacoEditor
          height="100%"
          language={language}
          theme="vs-dark"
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
          onMount={handleEditorMount}
        />
      </div>
    </div>
  );
};

export default CollaborativeMonacoEditor;
