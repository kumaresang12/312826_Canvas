# EPIC-005: Offline Cache — VSCode Desktop Offline Editing

> **Epic ID**: EPIC-005  
> **Status**: Draft  
> **Priority**: P1 - High (MVP)  
> **Owner**: Canvas Desktop Team  
> **Created**: January 2026  
> **Target Release**: MVP v1.0  
> **Estimated Effort**: 4 Sprints

---

## 1. Executive Summary

This epic delivers **offline editing capabilities for VSCode Desktop** through an encrypted local cache. Users can access recently opened canvases offline, make edits, and resync when connectivity is restored. The system handles conflicts gracefully and ensures data security through encryption with remotely-controlled key rotation.

---

## 2. Background & Context

### 2.1 Problem Statement

VSCode Desktop users face unique challenges:
- **Network instability**: Working in planes, trains, poor connectivity areas
- **Enterprise networks**: VPN issues, firewall blocks
- **Productivity**: Should not be blocked when server is temporarily unavailable
- **Security**: Local cache must be encrypted (laptop theft risk)

### 2.2 Business Value

| Value | Description |
|-------|-------------|
| **Productivity** | Work continues regardless of connectivity |
| **User Experience** | Seamless transition between online/offline |
| **Security** | Encrypted cache protects sensitive data |
| **Enterprise Trust** | Remote key rotation for compromised devices |

### 2.3 Web vs VSCode

| Capability | Web | VSCode Desktop |
|------------|-----|----------------|
| Offline Access | ❌ No | ✅ Yes |
| Local Cache | ❌ No | ✅ Encrypted |
| Key Rotation | N/A | ✅ Remote controlled |
| Conflict Handling | ✅ Real-time | ✅ On resync |

---

## 3. Goals & Objectives

### 3.1 Primary Goals

1. ✅ Users can open recently accessed canvases offline
2. ✅ Users can edit canvases while offline
3. ✅ Edits sync automatically when connectivity restores
4. ✅ Conflicts are detected and user can resolve them
5. ✅ Local cache is encrypted at rest
6. ✅ Encryption keys can be rotated remotely

### 3.2 Success Metrics

| Metric | Target |
|--------|--------|
| Offline cache hit rate | > 95% (for recent canvases) |
| Resync success rate | > 99% |
| Conflict detection accuracy | 100% |
| Zero data loss during resync | 0 |
| Encryption compliance | 100% |
| Key rotation response time | < 5 minutes |

---

## 4. Scope

### 4.1 In Scope (MVP)

- ✅ Local encrypted cache for recent canvases
- ✅ Offline read access to cached canvases
- ✅ Offline edit with local version tracking
- ✅ Automatic sync on connectivity restore
- ✅ Conflict detection and resolution UI
- ✅ AES-256 encryption for cache
- ✅ Remote key rotation via `rotation_epoch`
- ✅ Cache invalidation on key rotation
- ✅ Cache size limits and LRU eviction

### 4.2 Out of Scope

- ❌ Offline AI actions (requires server)
- ❌ Offline export (requires server)
- ❌ Offline collaboration (requires server)
- ❌ Selective sync (all-or-nothing for MVP)

---

## 5. Technical Architecture

### 5.1 System Components

```
┌─────────────────────────────────────────────────────────────────┐
│                     VSCode Desktop Client                        │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │                    Canvas Extension                         ││
│  │  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐ ││
│  │  │ Editor UI   │  │ Sync Manager│  │ Conflict Resolver   │ ││
│  │  └─────────────┘  └─────────────┘  └─────────────────────┘ ││
│  │  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐ ││
│  │  │ Online/     │  │ Network     │  │ Connectivity        │ ││
│  │  │ Offline Mgr │  │ Queue       │  │ Monitor             │ ││
│  │  └─────────────┘  └─────────────┘  └─────────────────────┘ ││
│  └─────────────────────────────────────────────────────────────┘│
│                                │                                 │
│                                ▼                                 │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │                    Cache Layer                               ││
│  │  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐ ││
│  │  │ Cache       │  │ Encryption  │  │ Key Manager         │ ││
│  │  │ Manager     │  │ Engine      │  │ (rotation_epoch)    │ ││
│  │  └─────────────┘  └─────────────┘  └─────────────────────┘ ││
│  │  ┌─────────────┐  ┌─────────────┐                         ││
│  │  │ LRU Eviction│  │ Version     │                         ││
│  │  │ Policy      │  │ Tracker     │                         ││
│  │  └─────────────┘  └─────────────┘                         ││
│  └─────────────────────────────────────────────────────────────┘│
│                                │                                 │
│                                ▼                                 │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │                  Encrypted Local Storage                     ││
│  │  ┌─────────────────────────────────────────────────────────┐││
│  │  │   SQLite Database (encrypted via SQLCipher)             │││
│  │  │   ~/.vscode/extensions/canvas/cache/canvas.db           │││
│  │  └─────────────────────────────────────────────────────────┘││
│  └─────────────────────────────────────────────────────────────┘│
└─────────────────────────────────────────────────────────────────┘
                                │
                    ┌───────────┴───────────┐
                    │ When Online           │
                    ▼                       ▼
┌─────────────────────────────┐  ┌─────────────────────────────┐
│      Canvas BFF              │  │      Client Policy API      │
│  (Normal API operations)     │  │  GET /v1/client/policy      │
│                              │  │  - cache_policy_version     │
│                              │  │  - rotation_epoch           │
└─────────────────────────────┘  └─────────────────────────────┘
```

### 5.2 Local Storage Schema

#### 5.2.1 Encrypted SQLite Database (SQLCipher)

```sql
-- ═══════════════════════════════════════════════════════════════
-- LOCAL CACHE METADATA
-- ═══════════════════════════════════════════════════════════════
CREATE TABLE cache_metadata (
    key             TEXT PRIMARY KEY,
    value           TEXT NOT NULL
);

-- Metadata entries:
-- 'cache_policy_version' -> '1.2.3'
-- 'rotation_epoch' -> '1704627600'
-- 'last_sync' -> '2026-01-07T10:00:00Z'
-- 'user_id' -> 'uuid'
-- 'tenant_id' -> 'uuid'

-- ═══════════════════════════════════════════════════════════════
-- CACHED CANVASES
-- ═══════════════════════════════════════════════════════════════
CREATE TABLE cached_canvases (
    canvas_id           TEXT PRIMARY KEY,
    tenant_id           TEXT NOT NULL,
    
    -- Canvas Data (encrypted JSON blob)
    canvas_data         BLOB NOT NULL,      -- Full canvas with blocks
    
    -- Version Info
    server_version      INTEGER NOT NULL,   -- Last known server version
    local_version       INTEGER NOT NULL,   -- Local version (may differ)
    etag                TEXT NOT NULL,
    
    -- Timestamps
    cached_at           TEXT NOT NULL,      -- When cached
    last_accessed       TEXT NOT NULL,      -- For LRU eviction
    last_modified_local TEXT,               -- If edited offline
    
    -- Sync State
    sync_state          TEXT NOT NULL,      -- 'synced', 'pending_upload', 'conflict'
    
    -- Size for quota management
    size_bytes          INTEGER NOT NULL
);

CREATE INDEX idx_cached_canvases_accessed ON cached_canvases(last_accessed DESC);
CREATE INDEX idx_cached_canvases_sync ON cached_canvases(sync_state);

-- ═══════════════════════════════════════════════════════════════
-- OFFLINE EDITS (pending sync)
-- ═══════════════════════════════════════════════════════════════
CREATE TABLE offline_edits (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    canvas_id           TEXT NOT NULL REFERENCES cached_canvases(canvas_id),
    
    -- Edit Details
    edit_type           TEXT NOT NULL,      -- 'block_add', 'block_update', 'block_delete', 'metadata_update'
    edit_data           BLOB NOT NULL,      -- JSON of the edit operation
    
    -- Ordering
    sequence_number     INTEGER NOT NULL,   -- Order of edits
    
    -- Timestamps
    created_at          TEXT NOT NULL,
    
    -- Sync State
    synced              INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX idx_offline_edits_canvas ON offline_edits(canvas_id, sequence_number);
CREATE INDEX idx_offline_edits_pending ON offline_edits(synced) WHERE synced = 0;

-- ═══════════════════════════════════════════════════════════════
-- CONFLICT SNAPSHOTS (for resolution UI)
-- ═══════════════════════════════════════════════════════════════
CREATE TABLE conflict_snapshots (
    canvas_id           TEXT PRIMARY KEY,
    
    -- Your local version
    local_canvas        BLOB NOT NULL,
    local_version       INTEGER NOT NULL,
    
    -- Server version
    server_canvas       BLOB NOT NULL,
    server_version      INTEGER NOT NULL,
    
    -- Conflict metadata
    detected_at         TEXT NOT NULL,
    conflicting_blocks  TEXT NOT NULL       -- JSON array of block IDs
);
```

### 5.3 Encryption Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                    KEY HIERARCHY                                 │
└─────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────┐
│  Master Key (MK)                                                 │
│  ├── Derived from: user_password + rotation_epoch + salt        │
│  ├── Algorithm: Argon2id (memory-hard KDF)                      │
│  └── Purpose: Encrypt Data Encryption Key (DEK)                 │
└─────────────────────────────────────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│  Data Encryption Key (DEK)                                       │
│  ├── Generated: Randomly per database                           │
│  ├── Stored: Encrypted with MK in system keychain               │
│  ├── Algorithm: AES-256-GCM                                     │
│  └── Purpose: Encrypt SQLite database (SQLCipher)               │
└─────────────────────────────────────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│  Encrypted SQLite Database                                       │
│  ├── Path: ~/.vscode/extensions/canvas/cache/canvas.db          │
│  ├── Encryption: SQLCipher (page-level encryption)              │
│  └── Contents: Cached canvases, offline edits, metadata         │
└─────────────────────────────────────────────────────────────────┘
```

### 5.4 Key Rotation Flow

```
┌─────────────────────────────────────────────────────────────────┐
│                    KEY ROTATION FLOW                             │
└─────────────────────────────────────────────────────────────────┘

1. Admin triggers key rotation (e.g., device compromised)
   ┌──────────────┐
   │ Admin Portal │─── PUT /v1/tenants/{id}/settings ───▶ Server
   │              │    { "rotation_epoch": 1704713999 }
   └──────────────┘

2. Next time VSCode connects:
   ┌──────────────────┐
   │ VSCode Client    │─── GET /v1/client/policy ───▶ BFF
   └──────────────────┘
            │
            │ Response includes new rotation_epoch
            ▼
   ┌──────────────────┐
   │ Compare epochs   │
   │ Local: 1704627600│
   │ Server: 1704713999│
   │ Server > Local   │
   └──────────────────┘
            │
            │ Epoch changed → invalidate cache
            ▼
   ┌──────────────────────────────────────────────────────────┐
   │ CACHE INVALIDATION SEQUENCE                              │
   │                                                          │
   │ 1. Delete encrypted database file                        │
   │ 2. Delete DEK from system keychain                       │
   │ 3. Generate new DEK with new rotation_epoch              │
   │ 4. Create fresh database                                 │
   │ 5. Re-cache canvases from server                         │
   └──────────────────────────────────────────────────────────┘
```

### 5.5 Sync Flow

```
┌─────────────────────────────────────────────────────────────────┐
│                      SYNC STATE MACHINE                          │
└─────────────────────────────────────────────────────────────────┘

                    ┌──────────────┐
        ┌──────────│   SYNCED     │◀─────────────┐
        │          └──────────────┘              │
        │                 │                      │
        │ User edits      │ Server update        │ Sync success
        │ offline         │ received             │
        ▼                 ▼                      │
┌──────────────┐   ┌──────────────┐             │
│   PENDING    │   │   STALE      │             │
│   UPLOAD     │   │   (fetch)    │             │
└──────────────┘   └──────────────┘             │
        │                 │                      │
        │ Connectivity    │ Connectivity         │
        │ restored        │ restored             │
        ▼                 ▼                      │
┌───────────────────────────────────────────────┐
│                SYNC OPERATION                  │
│                                               │
│  1. Fetch server version                      │
│  2. Compare with local version                │
│                                               │
│  If server_version == local_base_version:    │
│     → Upload local changes (PATCH)            │
│     → Success → SYNCED                        │
│                                               │
│  If server_version > local_base_version:     │
│     → CONFLICT detected                       │
│                                               │
└───────────────────────────────────────────────┘
                    │
        ┌───────────┴───────────┐
        │                       │
        ▼                       ▼
┌──────────────┐         ┌──────────────┐
│   CONFLICT   │         │   SYNCED     │
└──────────────┘         └──────────────┘
        │
        │ User resolves
        ▼
┌───────────────────────────────────────────────┐
│           CONFLICT RESOLUTION                  │
│                                               │
│  Options:                                     │
│  1. Keep local → Upload as new version        │
│  2. Keep server → Discard local changes       │
│  3. Merge → Manual merge (future)             │
│                                               │
└───────────────────────────────────────────────┘
        │
        ▼
┌──────────────┐
│   SYNCED     │
└──────────────┘
```

---

## 6. User Stories

### 6.1 Offline Access

| ID | Story | Points | Priority |
|----|-------|--------|----------|
| STORY-078 | As a user, I want to open recently accessed canvases offline | 5 | P0 |
| STORY-079 | As a user, I want to see which canvases are available offline | 3 | P0 |
| STORY-080 | As a user, I want to see an offline indicator in the UI | 2 | P0 |
| STORY-081 | As a system, I must automatically cache recently opened canvases | 3 | P0 |

### 6.2 Offline Editing

| ID | Story | Points | Priority |
|----|-------|--------|----------|
| STORY-082 | As a user, I want to edit cached canvases while offline | 5 | P0 |
| STORY-083 | As a user, I want my offline edits to be preserved | 3 | P0 |
| STORY-084 | As a user, I want to see pending sync indicator for offline edits | 2 | P0 |
| STORY-085 | As a system, I must track offline edits in order | 3 | P0 |

### 6.3 Resync

| ID | Story | Points | Priority |
|----|-------|--------|----------|
| STORY-086 | As a user, I want offline edits to sync automatically when online | 5 | P0 |
| STORY-087 | As a user, I want to see sync progress | 2 | P1 |
| STORY-088 | As a user, I want to be notified of sync errors | 2 | P0 |
| STORY-089 | As a user, I want to manually trigger sync | 2 | P1 |

### 6.4 Conflict Resolution

| ID | Story | Points | Priority |
|----|-------|--------|----------|
| STORY-090 | As a user, I want to be notified when a conflict is detected | 3 | P0 |
| STORY-091 | As a user, I want to see both versions when there's a conflict | 5 | P0 |
| STORY-092 | As a user, I want to choose to keep my local changes | 3 | P0 |
| STORY-093 | As a user, I want to choose to keep server changes | 3 | P0 |
| STORY-094 | As a user, I want to see which blocks have conflicts | 5 | P1 |

### 6.5 Security & Encryption

| ID | Story | Points | Priority |
|----|-------|--------|----------|
| STORY-095 | As a system, I must encrypt the local cache (AES-256) | 5 | P0 |
| STORY-096 | As a system, I must invalidate cache on key rotation | 3 | P0 |
| STORY-097 | As a system, I must check rotation_epoch on every sync | 2 | P0 |
| STORY-098 | As an admin, I want to trigger remote key rotation | 3 | P0 |

### 6.6 Cache Management

| ID | Story | Points | Priority |
|----|-------|--------|----------|
| STORY-099 | As a system, I must limit cache size (configurable) | 3 | P0 |
| STORY-100 | As a system, I must evict old canvases using LRU | 3 | P0 |
| STORY-101 | As a user, I want to manually clear the cache | 2 | P1 |
| STORY-102 | As a user, I want to see cache storage usage | 2 | P2 |

---

## 7. API Specifications

### 7.1 Client Policy Endpoint

```http
GET /v1/client/policy
Authorization: Bearer {token}
X-Tenant-ID: {tenant_id}
```

**Response (200 OK):**
```json
{
  "cache_policy_version": "1.2.3",
  "rotation_epoch": 1704713999,
  "cache_settings": {
    "max_size_mb": 500,
    "max_canvases": 50,
    "ttl_days": 30
  },
  "export_formats": ["pdf", "png", "docx", "pptx", "zip"],
  "export_constraints": {
    "max_pages": 100,
    "max_file_size_mb": 50
  }
}
```

### 7.2 Canvas Sync (Standard APIs)

**Fetch Canvas (for caching):**
```http
GET /v1/canvases/{canvas_id}
Authorization: Bearer {token}
X-Tenant-ID: {tenant_id}
```

**Response includes `ETag` header for OCC.**

**Upload Offline Edits:**
```http
PATCH /v1/canvases/{canvas_id}
Authorization: Bearer {token}
X-Tenant-ID: {tenant_id}
If-Match: "{etag}"
X-Idempotency-Key: {uuid}

{
  "blocks": [...],
  "offline_edits": true,
  "edit_sequence": [1, 2, 3, 4, 5]
}
```

**Response (409 Conflict):**
```json
{
  "error": "CONFLICT",
  "message": "Canvas was modified on server while you were offline",
  "your_base_version": 3,
  "current_version": 5,
  "current_etag": "new-etag",
  "resolution_options": [
    "KEEP_LOCAL",
    "KEEP_SERVER",
    "MANUAL_MERGE"
  ]
}
```

---

## 8. Conflict Resolution UI

```
┌─────────────────────────────────────────────────────────────────┐
│  ⚠️  SYNC CONFLICT DETECTED                                     │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  Your offline changes conflict with changes made on the server. │
│                                                                  │
│  ┌────────────────────────┬────────────────────────┐           │
│  │   YOUR VERSION (v3)    │   SERVER VERSION (v5)  │           │
│  ├────────────────────────┼────────────────────────┤           │
│  │ # Introduction         │ # Introduction         │           │
│  │                        │                        │           │
│  │ This is my local edit  │ This was edited by     │           │
│  │ that I made offline.   │ someone else online.   │           │
│  │                        │                        │           │
│  │ Block 2: [MODIFIED]    │ Block 2: [MODIFIED]    │           │
│  │ Block 3: [ADDED]       │ Block 4: [ADDED]       │           │
│  └────────────────────────┴────────────────────────┘           │
│                                                                  │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │ Resolution Options:                                         ││
│  │                                                             ││
│  │  [Keep My Changes]   - Overwrite server with your version   ││
│  │  [Keep Server]       - Discard your offline changes         ││
│  │  [Cancel]            - Keep conflict state, decide later    ││
│  │                                                             ││
│  └─────────────────────────────────────────────────────────────┘│
└─────────────────────────────────────────────────────────────────┘
```

---

## 9. Audit Events

| Event | Trigger | Required Fields |
|-------|---------|-----------------|
| `cache.canvas_cached` | Canvas cached locally | canvas_id, user_id, size_bytes |
| `cache.canvas_evicted` | Canvas evicted (LRU) | canvas_id, user_id, reason |
| `cache.invalidated` | Key rotation triggered | user_id, tenant_id, old_epoch, new_epoch |
| `offline.edit_created` | User edits offline | canvas_id, user_id, edit_type |
| `offline.sync_started` | Sync begins | canvas_id, user_id, pending_edits |
| `offline.sync_completed` | Sync succeeds | canvas_id, user_id, edits_synced |
| `offline.conflict_detected` | Conflict found | canvas_id, user_id, local_version, server_version |
| `offline.conflict_resolved` | User resolves | canvas_id, user_id, resolution_type |

---

## 10. Non-Functional Requirements

### 10.1 Performance

| Metric | Target |
|--------|--------|
| Cache read latency | < 50ms |
| Cache write latency | < 100ms |
| Sync initiation (online detection) | < 2s |
| Full sync (10 edits) | < 5s |

### 10.2 Security

| Requirement | Implementation |
|-------------|----------------|
| Encryption at rest | AES-256-GCM (SQLCipher) |
| Key derivation | Argon2id |
| Key storage | System keychain (macOS Keychain, Windows Credential Manager) |
| Remote invalidation | rotation_epoch check on every connection |

### 10.3 Storage

| Metric | Default |
|--------|---------|
| Max cache size | 500 MB |
| Max cached canvases | 50 |
| Cache TTL | 30 days |

---

## 11. Dependencies

### 11.1 Internal Dependencies

| Dependency | Type | Description |
|------------|------|-------------|
| EPIC-001 | Required | Canvas Authoring (OCC, versioning) |
| EPIC-007 | Required | Platform Foundation (Auth, Client Policy API) |

### 11.2 External Dependencies

| Dependency | Version | Purpose |
|------------|---------|---------|
| SQLCipher | 4.x | Encrypted SQLite |
| Argon2 | 1.3 | Key derivation |
| VSCode Extension API | Latest | Extension integration |

---

## 12. Risks & Mitigations

| Risk | Impact | Probability | Mitigation |
|------|--------|-------------|------------|
| Cache corruption | High | Low | Integrity checks, auto-repair, re-sync |
| Key derivation too slow | Medium | Low | Tune Argon2 parameters for target hardware |
| Large canvas sync conflicts | High | Medium | Block-level conflict detection, granular resolution |
| User loses offline edits | High | Low | Explicit conflict resolution, backup before discard |

---

## 13. Acceptance Criteria

### 13.1 Must Have (MVP)

- [ ] User can open recent canvases offline
- [ ] User can edit canvases offline
- [ ] Offline edits sync automatically when online
- [ ] Conflicts are detected on sync
- [ ] User can resolve conflicts (keep local/server)
- [ ] Cache is encrypted (AES-256)
- [ ] Key rotation invalidates cache

### 13.2 Should Have

- [ ] Offline indicator in UI
- [ ] Sync progress indicator
- [ ] Manual cache clear

### 13.3 Could Have

- [ ] Block-level conflict resolution
- [ ] Cache usage statistics

---

## 14. Timeline

| Milestone | Target Date | Status |
|-----------|-------------|--------|
| Encrypted Cache Infrastructure | Sprint 4 | ⏳ |
| Offline Read Access | Sprint 4 | ⏳ |
| Offline Edit Tracking | Sprint 5 | ⏳ |
| Sync Logic | Sprint 5-6 | ⏳ |
| Conflict Detection & UI | Sprint 6 | ⏳ |
| Key Rotation | Sprint 7 | ⏳ |
| Integration Testing | Sprint 7 | ⏳ |

---

## 15. Related Documents

- [PRD - Canvas Backend](../requirements/functional/prd.md)
- [EPIC-001 - Canvas Authoring](./EPIC-001-canvas-authoring.md)
- [EPIC-002 - Collaboration](./EPIC-002-collaboration.md)

---

*End of Epic*

