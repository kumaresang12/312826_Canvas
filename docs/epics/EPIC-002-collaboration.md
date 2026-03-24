# EPIC-002: Collaboration — Presence & Safe Co-Editing

> **Epic ID**: EPIC-002  
> **Status**: Draft  
> **Priority**: P0 - Critical (MVP)  
> **Owner**: Canvas Collaboration Team  
> **Created**: January 2026  
> **Target Release**: MVP v1.0 (Lite Mode), GA v2.0 (CRDT)  
> **Estimated Effort**: 3 Sprints (MVP), 6 Sprints (GA)

---

## 1. Executive Summary

This epic delivers real-time collaboration capabilities for Canvas. The **MVP (Lite Mode)** provides presence awareness and safe co-editing with explicit conflict handling. The **GA release** will add full CRDT-based real-time merge for seamless simultaneous editing.

---

## 2. Background & Context

### 2.1 Problem Statement

Enterprise teams need to collaborate on documents in real-time without:
- Losing each other's changes
- Silent overwrites that corrupt work
- Confusion about who is editing what
- Data inconsistency from concurrent edits

### 2.2 Business Value

| Value | Description |
|-------|-------------|
| **Team Productivity** | See who's working on what in real-time |
| **Data Integrity** | Never lose changes due to concurrent edits |
| **User Experience** | Modern, Google Docs-like collaboration |
| **Enterprise Trust** | Explicit conflict handling (no surprises) |

### 2.3 MVP vs GA Strategy

| Phase | Capability | Rationale |
|-------|------------|-----------|
| **MVP (Sprint 1-7)** | Presence + Explicit Conflicts | Ship fast, maintain data integrity |
| **GA (Post-MVP)** | CRDT Real-time Merge | Complex, requires stable foundation |

---

## 3. Goals & Objectives

### 3.1 MVP Goals (Lite Mode)

1. ✅ Users can see who else is viewing/editing a canvas (presence)
2. ✅ Users receive real-time notifications when others join/leave
3. ✅ Concurrent edits are detected and surfaced as explicit conflicts
4. ✅ No silent overwrites — ever
5. ✅ Graceful session timeout and cleanup

### 3.2 GA Goals (CRDT Mode)

1. ✅ Multiple users can edit the same block simultaneously
2. ✅ Changes merge automatically without conflicts
3. ✅ Cursor position and selection sync in real-time
4. ✅ Works offline with automatic reconciliation

### 3.3 Success Metrics

| Metric | MVP Target | GA Target |
|--------|------------|-----------|
| Presence update latency (P95) | < 500ms | < 100ms |
| Conflict detection rate | 100% | N/A (auto-merge) |
| Session cleanup accuracy | 100% | 100% |
| Concurrent edit data loss | 0% | 0% |
| User satisfaction (collaboration) | > 80% | > 95% |

---

## 4. Scope

### 4.1 In Scope (MVP)

- ✅ Session lifecycle management (join, heartbeat, leave)
- ✅ Presence awareness via WebSocket
- ✅ Real-time presence events (user joined, user left)
- ✅ Optimistic concurrency with If-Match/ETag
- ✅ Explicit 409 Conflict responses
- ✅ Conflict resolution guidance to users
- ✅ Heartbeat-based session expiry
- ✅ Stable block IDs (CRDT-ready foundation)

### 4.2 In Scope (GA)

- ✅ CRDT implementation for block-level merging
- ✅ Cursor and selection synchronization
- ✅ Real-time character-by-character updates
- ✅ Offline editing with reconciliation
- ✅ Operation transformation fallback

### 4.3 Out of Scope

- ❌ Voice/video communication
- ❌ Comments and annotations (separate epic)
- ❌ @mentions and notifications (separate epic)

---

## 5. Technical Architecture

### 5.1 System Components (MVP)

```
┌─────────────────────────────────────────────────────────────────┐
│                   Canvas Web / VSCode Client                     │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐ │
│  │ Presence UI     │  │ Conflict Dialog │  │ WebSocket Mgr   │ │
│  └─────────────────┘  └─────────────────┘  └─────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
                    │ WebSocket │ HTTP
                    ▼           ▼
┌─────────────────────────────────────────────────────────────────┐
│                         Canvas BFF                               │
│  ┌─────────────────┐  ┌─────────────────────────────────────┐  │
│  │ WS Connection   │  │ Session Validator                   │  │
│  │ Manager         │  │                                     │  │
│  └─────────────────┘  └─────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│                   Collaboration Service                          │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐ │
│  │ Session Registry│  │ Presence Stream │  │ Heartbeat       │ │
│  │                 │  │                 │  │ Expirer         │ │
│  └─────────────────┘  └─────────────────┘  └─────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│                         Data Layer                               │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐ │
│  │   Redis         │  │   PostgreSQL    │  │   Redis PubSub  │ │
│  │   (Sessions)    │  │   (Canvas Core) │  │   (Events)      │ │
│  └─────────────────┘  └─────────────────┘  └─────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
```

### 5.2 Database Schema

#### 5.2.1 Session Storage: Redis

**Why Redis for Sessions?**
- Ultra-low latency for presence updates
- Built-in TTL for automatic session expiry
- PubSub for real-time event broadcasting
- Atomic operations for session state

```
Session Data Structure (Redis Hash):
────────────────────────────────────

session:{session_id} = {
  "user_id": "uuid",
  "user_name": "John Doe",
  "canvas_id": "uuid",
  "tenant_id": "uuid",
  "joined_at": "2026-01-07T10:00:00Z",
  "last_heartbeat": "2026-01-07T10:05:00Z",
  "client_type": "web|vscode",
  "cursor_position": "{block_id, offset}",  # GA only
  "selection": "{start, end}"               # GA only
}
TTL: 60 seconds (refreshed on heartbeat)

Canvas Sessions Index (Redis Set):
──────────────────────────────────

canvas_sessions:{canvas_id} = [
  "session_id_1",
  "session_id_2",
  ...
]

User Sessions Index (Redis Set):
────────────────────────────────

user_sessions:{user_id} = [
  "session_id_1",
  "session_id_2",
  ...
]
```

#### 5.2.2 PubSub Channels (Redis)

```
Presence Events Channel:
────────────────────────

Channel: canvas_presence:{canvas_id}

Events:
├── USER_JOINED   { session_id, user_id, user_name, joined_at }
├── USER_LEFT     { session_id, user_id, reason: "disconnect|timeout|explicit" }
├── CURSOR_MOVED  { session_id, block_id, offset }          # GA only
└── SELECTION     { session_id, start, end }                 # GA only

Canvas Events Channel:
──────────────────────

Channel: canvas_events:{canvas_id}

Events:
├── CANVAS_UPDATED    { version_id, author_id, blocks_changed }
├── CONFLICT_DETECTED { your_version, current_version, conflicting_blocks }
└── CANVAS_LOCKED     { locked_by, reason }                  # Admin only
```

#### 5.2.3 PostgreSQL Tables (Audit & History)

```sql
-- ═══════════════════════════════════════════════════════════════
-- COLLABORATION SESSION HISTORY (for audit)
-- ═══════════════════════════════════════════════════════════════
CREATE TABLE collaboration_sessions (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    canvas_id       UUID NOT NULL REFERENCES canvases(id),
    user_id         UUID NOT NULL,
    tenant_id       UUID NOT NULL,
    session_start   TIMESTAMPTZ NOT NULL,
    session_end     TIMESTAMPTZ,
    client_type     VARCHAR(20) NOT NULL,
    end_reason      VARCHAR(20),  -- 'disconnect', 'timeout', 'explicit', 'error'
    
    -- Metrics
    heartbeat_count INTEGER DEFAULT 0,
    edits_made      INTEGER DEFAULT 0
);

-- Index for session history queries
CREATE INDEX idx_collab_sessions_canvas ON collaboration_sessions(canvas_id, session_start DESC);
CREATE INDEX idx_collab_sessions_user ON collaboration_sessions(user_id, session_start DESC);

-- ═══════════════════════════════════════════════════════════════
-- CONFLICT LOG (for analytics and debugging)
-- ═══════════════════════════════════════════════════════════════
CREATE TABLE conflict_log (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    canvas_id           UUID NOT NULL REFERENCES canvases(id),
    user_id             UUID NOT NULL,
    tenant_id           UUID NOT NULL,
    occurred_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    user_version        INTEGER NOT NULL,
    current_version     INTEGER NOT NULL,
    conflicting_blocks  UUID[],
    resolution          VARCHAR(20),  -- 'rebased', 'discarded', 'merged'
    resolution_time_ms  INTEGER
);
```

### 5.3 WebSocket Protocol

#### 5.3.1 Connection Flow

```
Client                          BFF                     Collaboration Service
   │                             │                              │
   │─── WS Connect ─────────────▶│                              │
   │    /v1/canvases/{id}/stream │                              │
   │                             │                              │
   │◀── AUTH_REQUIRED ───────────│                              │
   │                             │                              │
   │─── AUTH { token } ─────────▶│                              │
   │                             │─── Validate Token ──────────▶│
   │                             │◀── Valid ───────────────────│
   │                             │                              │
   │                             │─── Register Session ────────▶│
   │                             │◀── Session Created ─────────│
   │                             │                              │
   │◀── CONNECTED { session_id }─│                              │
   │                             │                              │
   │◀── PRESENCE { users: [...]}─│◀─── Broadcast ──────────────│
   │                             │                              │
   │─── HEARTBEAT ──────────────▶│─── Refresh TTL ────────────▶│
   │◀── HEARTBEAT_ACK ──────────│◀────────────────────────────│
   │                             │                              │
   │    ... editing ...          │                              │
   │                             │                              │
   │◀── USER_JOINED { user } ───│◀─── PubSub ─────────────────│
   │                             │                              │
   │─── DISCONNECT ─────────────▶│─── Remove Session ─────────▶│
   │                             │─── Broadcast USER_LEFT ────▶│
```

#### 5.3.2 Message Types

```typescript
// Client → Server Messages
type ClientMessage =
  | { type: "AUTH"; token: string }
  | { type: "HEARTBEAT" }
  | { type: "CURSOR_UPDATE"; block_id: string; offset: number }  // GA
  | { type: "SELECTION_UPDATE"; start: Position; end: Position }  // GA
  | { type: "DISCONNECT" };

// Server → Client Messages
type ServerMessage =
  | { type: "AUTH_REQUIRED" }
  | { type: "CONNECTED"; session_id: string }
  | { type: "HEARTBEAT_ACK"; server_time: string }
  | { type: "PRESENCE"; users: User[] }
  | { type: "USER_JOINED"; user: User }
  | { type: "USER_LEFT"; user_id: string; reason: string }
  | { type: "CANVAS_UPDATED"; version: Version }
  | { type: "CONFLICT"; details: ConflictDetails }
  | { type: "CURSOR_UPDATE"; user_id: string; position: Position }  // GA
  | { type: "ERROR"; code: string; message: string };
```

### 5.4 Conflict Detection & Resolution (MVP)

```
┌─────────────────────────────────────────────────────────────────┐
│                    Conflict Detection Flow                       │
└─────────────────────────────────────────────────────────────────┘

User A                    Server                    User B
   │                         │                         │
   │  GET canvas (v1)        │                         │
   │◀────────────────────────│         GET canvas (v1) │
   │                         │◀────────────────────────│
   │                         │                         │
   │  [Editing...]           │         [Editing...]    │
   │                         │                         │
   │  PATCH (If-Match: v1)   │                         │
   │────────────────────────▶│                         │
   │                         │  ✓ v1 matches           │
   │                         │  Create v2              │
   │◀─── 200 OK (v2) ────────│                         │
   │                         │                         │
   │                         │   PATCH (If-Match: v1)  │
   │                         │◀────────────────────────│
   │                         │  ✗ v1 != v2 (current)   │
   │                         │                         │
   │                         │─── 409 Conflict ───────▶│
   │                         │   {                     │
   │                         │     your_version: 1,    │
   │                         │     current_version: 2, │
   │                         │     guidance: "rebase"  │
   │                         │   }                     │
   │                         │                         │
   │                         │         [User B fetches │
   │                         │          v2, rebases,   │
   │                         │          re-submits]    │
   │                         │                         │
   │                         │   PATCH (If-Match: v2)  │
   │                         │◀────────────────────────│
   │                         │  ✓ v2 matches           │
   │                         │  Create v3              │
   │                         │─── 200 OK (v3) ────────▶│
```

---

## 6. User Stories

### 6.1 Session Management

| ID | Story | Points | Priority | Phase |
|----|-------|--------|----------|-------|
| STORY-025 | As a user, I want to join a canvas editing session | 3 | P0 | MVP |
| STORY-026 | As a user, I want to leave a session explicitly | 2 | P1 | MVP |
| STORY-027 | As a system, I must expire sessions after 60s without heartbeat | 3 | P0 | MVP |
| STORY-028 | As a system, I must clean up sessions on WebSocket disconnect | 2 | P0 | MVP |

### 6.2 Presence Awareness

| ID | Story | Points | Priority | Phase |
|----|-------|--------|----------|-------|
| STORY-029 | As a user, I want to see avatars of others viewing the canvas | 3 | P0 | MVP |
| STORY-030 | As a user, I want to see when someone joins the canvas | 2 | P0 | MVP |
| STORY-031 | As a user, I want to see when someone leaves the canvas | 2 | P0 | MVP |
| STORY-032 | As a user, I want to see where others' cursors are | 5 | P0 | GA |
| STORY-033 | As a user, I want to see others' text selections | 3 | P1 | GA |

### 6.3 Conflict Handling

| ID | Story | Points | Priority | Phase |
|----|-------|--------|----------|-------|
| STORY-034 | As a user, I want to be notified when my edit conflicts | 3 | P0 | MVP |
| STORY-035 | As a user, I want clear guidance on resolving conflicts | 5 | P0 | MVP |
| STORY-036 | As a user, I want to see what changed in the conflicting version | 8 | P1 | MVP |
| STORY-037 | As a system, I must never silently overwrite others' changes | 2 | P0 | MVP |

### 6.4 CRDT Real-time Merge (GA)

| ID | Story | Points | Priority | Phase |
|----|-------|--------|----------|-------|
| STORY-038 | As a user, I want to see others' edits appear in real-time | 13 | P0 | GA |
| STORY-039 | As a user, I want simultaneous edits to merge automatically | 21 | P0 | GA |
| STORY-040 | As a user, I want offline edits to sync when reconnected | 13 | P0 | GA |

---

## 7. API Specifications

### 7.1 Register Session

```http
POST /v1/canvases/{canvas_id}/sessions
Authorization: Bearer {token}
X-Tenant-ID: {tenant_id}

{
  "client_type": "web",
  "client_version": "1.0.0"
}
```

**Response (201 Created):**
```json
{
  "session_id": "session-uuid",
  "websocket_url": "wss://api.canvas.reinvention.ai/v1/canvases/{id}/stream",
  "heartbeat_interval_ms": 30000,
  "session_timeout_ms": 60000,
  "current_users": [
    {
      "user_id": "user-uuid",
      "user_name": "Jane Doe",
      "avatar_url": "https://...",
      "joined_at": "2026-01-07T10:00:00Z",
      "client_type": "vscode"
    }
  ]
}
```

### 7.2 WebSocket Connection

```
WS /v1/canvases/{canvas_id}/stream
Sec-WebSocket-Protocol: canvas-collab-v1
```

### 7.3 Leave Session (Optional)

```http
DELETE /v1/canvases/{canvas_id}/sessions/{session_id}
Authorization: Bearer {token}
X-Tenant-ID: {tenant_id}
```

**Response (204 No Content)**

---

## 8. Audit Events

| Event | Trigger | Required Fields |
|-------|---------|-----------------|
| `collaboration.session_started` | User joins session | canvas_id, user_id, session_id, client_type |
| `collaboration.session_ended` | User leaves/timeout | canvas_id, user_id, session_id, duration_ms, end_reason |
| `collaboration.conflict_detected` | 409 Conflict returned | canvas_id, user_id, user_version, current_version |
| `collaboration.conflict_resolved` | User rebases and saves | canvas_id, user_id, resolution_type |

---

## 9. Non-Functional Requirements

### 9.1 Performance

| Metric | MVP Target | GA Target |
|--------|------------|-----------|
| WS connection time (P95) | < 500ms | < 200ms |
| Presence broadcast latency (P95) | < 500ms | < 100ms |
| Heartbeat round-trip (P95) | < 200ms | < 100ms |
| Max concurrent sessions/canvas | 50 | 100 |

### 9.2 Reliability

| Metric | Target |
|--------|--------|
| WebSocket availability | 99.9% |
| Session state consistency | 100% |
| Conflict detection accuracy | 100% |
| Graceful degradation | Yes (fallback to polling) |

---

## 10. Dependencies

### 10.1 Internal Dependencies

| Dependency | Type | Description |
|------------|------|-------------|
| EPIC-001 | Required | Canvas Authoring (OCC foundation) |
| EPIC-007 | Required | Platform Foundation (Auth, Multi-tenancy) |

### 10.2 External Dependencies

| Dependency | Version | Purpose |
|------------|---------|---------|
| Redis | 7+ | Session storage, PubSub |
| PostgreSQL | 15+ | Session history |
| WebSocket | RFC 6455 | Real-time communication |

---

## 11. Risks & Mitigations

| Risk | Impact | Probability | Mitigation |
|------|--------|-------------|------------|
| WebSocket connection instability | High | Medium | Auto-reconnect with exponential backoff |
| Session state inconsistency | High | Low | Redis transactions + periodic sync |
| Too many concurrent users | Medium | Low | Per-canvas session limits + queuing |
| CRDT complexity (GA) | High | Medium | Use proven library (Yjs), extensive testing |

---

## 12. Acceptance Criteria

### 12.1 Must Have (MVP)

- [ ] User can join a canvas session
- [ ] User sees list of other users in the canvas
- [ ] User receives notification when others join/leave
- [ ] Concurrent edit conflicts are detected (409)
- [ ] User receives clear conflict resolution guidance
- [ ] Sessions expire after 60s without heartbeat
- [ ] No silent overwrites ever occur

### 12.2 Should Have (MVP)

- [ ] User can explicitly leave a session
- [ ] Session history is logged for audit

### 12.3 Must Have (GA)

- [ ] Real-time cursor synchronization
- [ ] Automatic CRDT-based merge
- [ ] Offline editing with reconciliation

---

## 13. Timeline

| Milestone | Target Date | Status |
|-----------|-------------|--------|
| **MVP Phase** | | |
| Session Management Complete | Sprint 2 | ⏳ |
| Presence Awareness Complete | Sprint 2 | ⏳ |
| Conflict Detection Complete | Sprint 3 | ⏳ |
| MVP Integration Testing | Sprint 3 | ⏳ |
| **GA Phase** | | |
| CRDT Implementation | Sprint 8-10 | 🔮 |
| Cursor Sync | Sprint 11 | 🔮 |
| Offline Support | Sprint 12-13 | 🔮 |

---

## 14. Related Documents

- [PRD - Canvas Backend](../requirements/functional/prd.md)
- [EPIC-001 - Canvas Authoring](./EPIC-001-canvas-authoring.md)
- [EPIC-007 - Platform Foundation](./EPIC-007-platform-foundation.md)

---

*End of Epic*

