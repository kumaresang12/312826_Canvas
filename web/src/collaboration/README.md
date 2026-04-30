## Frontend Collaborative Document Flow Implementation

This directory contains the CRDT-based real-time collaborative markdown editing layer for the Canvas application. It integrates **Yjs** with **Monaco Editor** and communicates with the backend via a dedicated WebSocket connection.

### Architecture Overview

```
┌──────────────────────────────────────────────────────────────┐
│ React Components (UI)                                        │
│  • PreviewMarkdown.tsx         (right panel markdown view)   │
│  • FullScreenMarkdownPreview.tsx (deliverables tab)         │
│  • CollaborativeMonacoEditor.tsx (CRDT editor)              │
└─────────────────────┬──────────────────────────────────────┘
                      │
┌─────────────────────▼──────────────────────────────────────┐
│ Collaboration Layer                                          │
│  • useCollaborativeDocument()   (Yjs + Monaco binding)      │
│  • useDocumentCollabSocket()    (WS transport)              │
│  • session-api.ts               (visualization REST hooks)  │
│  • types.ts                     (shared interfaces)         │
└─────────────────────┬──────────────────────────────────────┘
                      │
┌─────────────────────▼──────────────────────────────────────┐
│ Backend (FastAPI + Redis + MinIO)                           │
│  • WebSocket: /ws/documents/{doc_id}                        │
│  • REST: GET /v1/documents/{doc_id}                         │
│  • REST: POST /v1/documents/{doc_id}/save                   │
└──────────────────────────────────────────────────────────────┘
```

### Key Files

#### Hooks

- **[useCollaborativeDocument.ts](./useCollaborativeDocument.ts)**
  - Central orchestrator for CRDT editing
  - Manages Y.Doc lifecycle
  - Loads initial state from backend
  - Binds Yjs to Monaco via `y-monaco`
  - Implements manual save
  - Tracks presence (collaborators)
  - Returns `CollaborativeDocumentState`

- **[useDocumentCollabSocket.ts](./useDocumentCollabSocket.ts)**
  - Low-level WebSocket transport
  - Handles binary (Yjs updates) + JSON (presence/system) frames
  - Bearer token auth via query param (MVP; can upgrade to subprotocol)
  - Exponential back-off reconnect (max 6 attempts)
  - 25s heartbeat ping

#### API Helpers

- **[../api/session-api.ts](../api/session-api.ts)**
  - `useGetMarkdownVisualizationByStepId()` → initial state from backend
  - `useSaveVisualization()` → persist markdown snapshots
  - Shared visualization API surface used by both preview and editor flows

#### Types & Constants

- **[types.ts](./types.ts)**
  - `CollaborativeDocumentState` — main return type
  - `CollabParticipant` — collaborator presence
  - `CollabConnectionStatus`, `CollabSaveStatus` — state enum
  - JSON message shapes (`CollabPresenceMessage`, `CollabSystemMessage`)
  - REST response shapes (`DocumentLoadResponse`, `DocumentSaveResponse`)

### Components

#### CollaborativeMonacoEditor

Located in `web/src/components/collaboration/CollaborativeMonacoEditor.tsx`

```tsx
<CollaborativeMonacoEditor
  docId={step.stepUuid}
  initialContent={markdownContent}
  language="markdown"
  readOnly={false}
/>
```

**Features:**
- Real-time multi-user editing
- Live connection indicator (dot + label)
- Collaborator avatars (up to 6 shown, +N overflow)
- Manual "Save" button with status feedback (saving/saved/error)
- Read-only mode support
- Automatic cleanup on unmount

### Integration Points

#### FullScreenMarkdownPreview (Deliverables Tab)

1. Added `isEditMode` state toggle
2. Added "Edit" button in header (only when collab is enabled + doc has content)
3. Renders `<CollaborativeMonacoEditor>` in edit mode, read-only markdown otherwise
4. Resets edit mode when switching steps

#### PreviewMarkdown (Right Panel)

1. Added `isEditMode` state toggle
2. Added "Edit" button in TOC header
3. Renders editor fullscreen when active
4. Falls back to read-only preview

### Configuration

Runtime config keys added to `src/config/runtime.ts`:

```typescript
export interface RuntimeConfig {
  // ... existing keys ...
  
  /** WebSocket base URL for document collaboration (ws:// or wss://).
   *  Defaults to VITE_API_BASE_URL with http(s) → ws(s) if not set. */
  VITE_COLLAB_WS_URL?: string;
  
  /** Set to "true" to enable CRDT collaborative editing features. */
  VITE_COLLAB_ENABLED?: string;
}
```

**Helper functions:**

- `getCollabWsBaseUrl()` — resolves WS URL (explicit config or derived from API base)
- `isCollabEnabled()` — checks if collab is enabled at runtime

### WebSocket Protocol

#### Binary Frames (Yjs)

Yjs state-vector and update payloads are sent as raw `ArrayBuffer`:
- **Client → Server**: Local edits as Yjs updates
- **Server → Client**: Remote updates from other collaborators

#### JSON Frames

Standard JSON objects with type discrimination:

```typescript
// Presence announcement
{ type: "presence", users: [ { userId, userName, color }, ... ] }

// System messages
{ type: "system", event: "doc_loaded" | "save_ack", payload?: {...} }

// Heartbeat
{ type: "ping" }
```

### Dependencies

- **yjs** (^13.6.27) — CRDT library
- **y-monaco** (^0.1.6) — Monaco editor binding for Yjs
- **@monaco-editor/react** (^4.7.0) — already installed

### Feature Flags

To enable the collaborative editing UI, set in `.env` or config.js:

```sh
VITE_COLLAB_ENABLED=true
VITE_COLLAB_WS_URL=ws://localhost:8000  # optional; defaults to API base with http→ws
```

If not set, the "Edit" buttons won't appear and all markdown views stay read-only.

### Manual Save Flow

1. User clicks "Save" button in the editor
2. `useCollaborativeDocument.save()` is called
3. Current Y.Text content is extracted
4. `POST /v1/documents/{doc_id}/save` is sent with `{ content }`
5. Backend persists to MinIO + Redis
6. UI shows "Saved ✓" for 3 seconds, then resets to "Save"

### Error Handling

- **Connection errors**: Exponential back-off, up to 6 reconnect attempts
- **Auth failures**: Query param token is invalid → `401` → disconnect
- **Save failures**: Button shows "Save failed" for 5 seconds, can retry
- **Network glitches**: Auto-reconnect preserves Y.Doc state, resync on reconnect

### Testing Notes

The implementation is designed to be testable:

1. **Socket layer** (`useDocumentCollabSocket`) — mock `getCollabWsBaseUrl()` and inject fake WebSocket
2. **Document layer** (`useCollaborativeDocument`) — mock the socket hook
3. **Component** (`CollaborativeMonacoEditor`) — mock the document hook
4. **Integration** — mock both hooks + fake backend endpoints

### Next Steps

1. ✅ Frontend code complete
2. ⏳ Backend implementation (Modules A, B, D from the README)
   - `GET /v1/documents/{doc_id}` — load persisted markdown
   - `POST /v1/documents/{doc_id}/save` — save current content
   - `/ws/documents/{doc_id}` — WebSocket CRDT transport
   - Redis for presence state
   - MinIO for document storage
3. ⏳ E2E testing once backend is deployed
4. ⏳ Cursor presence + awareness (future enhancement)

### References

- **Yjs docs**: https://docs.yjs.dev/
- **y-monaco**: https://github.com/yjs/y-monaco
- **Monaco Editor**: https://microsoft.github.io/monaco-editor/
