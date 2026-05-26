# RIAI-4849 Implementation Summary
## Visual Reference Guide

---

## 🎯 QUICK ANSWER

**Q: What backend changes are required for Ask Mode Session-to-Project conversion?**

**A**: ~30% new implementation needed; ~70% already exists

```
┌─────────────────────────────────────────────────────────────┐
│  BACKEND READINESS ASSESSMENT                               │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  ✅ Session-to-Project Conversion       [READY]              │
│  ✅ Chat History Storage                [READY]              │
│  ✅ Project Context Management          [READY]              │
│  ✅ Artifact/Output Storage             [READY]              │
│  ⚠️  Journey-Aware Response Building    [NEEDS ENHANCEMENT]  │
│  ❌ Chat→Context Toggle Action          [NEW - HIGH PRIORITY] │
│  ⚠️  Activity Logging                   [NEEDS ENHANCEMENT]  │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

---

## 📊 API INVENTORY AT A GLANCE

### Green (Ready to Use)
```
POST   /v1/projects                          Create project from chat session
PUT    /v1/chat-sessions/{chat_id}           Bind session to project
GET    /v1/chat-sessions/{chat_id}           Get session details
GET    /v1/chat-sessions/{chat_id}/messages  Retrieve chat history
POST   /v1/projects/{id}/context             Add context manually
GET    /v1/projects/{id}/context             List all contexts
GET    /v1/artifact/presigned-url            Download artifacts
```

### Red (Must Build)
```
POST   /v1/projects/{id}/context/from-chat/{chat_id}/{msg_id}
       → Toggle message as context boundary (AC5)

DELETE /v1/projects/{id}/context/from-chat/{chat_id}
       → Remove/update context boundary (AC5)
```

### Yellow (Needs Enhancement)
```
POST   /v1/projects
       → Skip journey validation for Ask Mode (AC3)

Streaming API
       → Filter journey actions in Ask Mode responses (AC10)

ProjectAuditLog
       → Track Ask Mode conversions (AC11)
```

---

## 🏗️ ARCHITECTURE: How It Works

### Current Ask Mode Session Flow
```
User in Ask Mode Session
    ↓
[Chat Messages] + [Construct Output] + [Artifacts/Files]
    ↓
Stored in ConversationHistory table
    ↓
All linked to ChatSession + tenant_id + user_id
```

### New: Ask Mode → Project Conversion Flow
```
┌──────────────────────────────────────────────────────────┐
│ INITIATION                                               │
├──────────────────────────────────────────────────────────┤
│ User clicks "Save as Project" in Ask Mode session        │
│                                                          │
│ Frontend → POST /v1/projects                            │
│            + chat_session_id in FormData                │
│            + project setup (name, team, etc)            │
└──────────────────────────────────────────────────────────┘
                        ↓
┌──────────────────────────────────────────────────────────┐
│ SERVER SIDE - PROJECT CREATION                          │
├──────────────────────────────────────────────────────────┤
│ 1. Validate: chat_session exists & user owns it        │
│ 2. NEW: If mode='ask', skip journey validation         │
│ 3. Create Project record                                │
│ 4. Link ChatSession to Project (project_id FK)         │
│ 5. Initialize Enterprise Memory project                │
│ 6. NEW: Log conversion to ActivityLog                  │
│ 7. Return project_id + chat_sessions                   │
└──────────────────────────────────────────────────────────┘
                        ↓
┌──────────────────────────────────────────────────────────┐
│ CONTINUATION                                             │
├──────────────────────────────────────────────────────────┤
│ ✅ Chat history preserved (already in DB)              │
│ ✅ Artifacts remain accessible (via presigned URLs)    │
│ ✅ Construct output preserved (in ConversationHistory) │
│ ✅ Session bound to project as originating_session     │
│ ✅ User continues conversation normally (no reset)     │
│                                                          │
│ NEW CAPABILITY:                                         │
│ User can now toggle messages → Project Context         │
│ (See "Toggle Chat to Context" below)                   │
└──────────────────────────────────────────────────────────┘
```

### New: Toggle Chat Message to Project Context
```
┌──────────────────────────────────────────────────────────┐
│ USER INTERACTION                                         │
├──────────────────────────────────────────────────────────┤
│ 1. Project already created from Ask Mode               │
│ 2. User hovers over message → "Add to Context" action  │
│ 3. User clicks                                          │
│                                                          │
│ Frontend → POST /v1/projects/{id}/context/from-chat    │
│              /{chat_id}/{message_id}                   │
└──────────────────────────────────────────────────────────┘
                        ↓
┌──────────────────────────────────────────────────────────┐
│ SERVER SIDE - PROCESS TOGGLE                            │
├──────────────────────────────────────────────────────────┤
│ 1. Fetch ALL messages from chat start → boundary msg   │
│    [Message 1] [Message 2] ... [SELECTED] ...          │
│                                                          │
│ 2. Format into readable context:                       │
│    [TIME] USER: "question here?"                       │
│    [TIME] ASSISTANT: "answer here"                     │
│    ... (preserves full conversation flow)              │
│                                                          │
│ 3. Submit to Enterprise Memory (ingestion API)         │
│    ↓ Returns ingestion_id                              │
│                                                          │
│ 4. Create ProjectContext record (points to EM content) │
│                                                          │
│ 5. NEW: Create ProjectChatContext record               │
│    (tracks boundary message + toggle state)            │
│                                                          │
│ 6. Return context_id + metadata                        │
└──────────────────────────────────────────────────────────┘
                        ↓
┌──────────────────────────────────────────────────────────┐
│ RESULT                                                   │
├──────────────────────────────────────────────────────────┤
│ ✅ Chat history now part of Project Context            │
│ ✅ EM uses it for subsequent responses (augmented)    │
│ ✅ User can toggle OFF or move boundary to new msg     │
│ ✅ Chat session continues normally (no interruption)   │
│ ✅ Toggle state persisted in DB                        │
└──────────────────────────────────────────────────────────┘
```

---

## 📋 ACCEPTANCE CRITERIA → CODE MAPPING

| AC | Requirement | Code Location | Status |
|----|---|---|---|
| **AC1** | Initiate via "Save as Project" | POST /v1/projects + frontend | ✅ Backend ready |
| **AC2** | Setup follows standard behavior | project_service_new.py | ✅ Ready |
| **AC3** | Create without journey | project_service_new.py (validate_journey) | 🟡 Add mode check |
| **AC4** | Preserve content | chat_service + artifact APIs | ✅ Ready |
| **AC5** | Toggle chat→context | NEW endpoints + service | ❌ Build |
| **AC6** | Cancel without conversion | Project setup flow | ✅ Ready |
| **AC7** | Bind session to project | POST /v1/projects | ✅ Ready |
| **AC8** | Context continuity | Chat service + EM | ✅ Ready |
| **AC9** | Project visibility | Project query APIs | ✅ Ready |
| **AC10** | No journey icons in Ask Mode | streaming_event_handlers.py | 🟡 Filter responses |
| **AC11** | Activity log entry | ProjectAuditLog service | 🟡 Add logging |

---

## 💾 DATABASE CHANGES NEEDED

### Current Schema (Being Used)
```sql
chat_session
├─ chat_id (PK)
├─ project_id (FK) ← Already supports binding
├─ type, mode, status
└─ ...

conversation_history
├─ message_id (PK)
├─ chat_id (FK)
├─ content, role, source
├─ minio_bucket, document_path
└─ ...

project
├─ project_id (PK)
├─ chat_session_id (FK) ← Marks originating session
├─ context (JSONB array) ← Can reference contexts
└─ ...

project_context
├─ context_id (PK)
├─ project_id (FK)
├─ attachments, ingestion_id
└─ ...
```

### NEW Table (Add)
```sql
project_chat_context  ← REQUIRED for AC5
├─ id (PK)
├─ project_id (FK) ┐ 
├─ chat_id (FK)    ├─ UNIQUE: one boundary per chat per project
├─ boundary_message_id (FK) ┘
├─ context_id (FK) ← Links to project_context
├─ is_active, messages_included
├─ created_at, updated_at
└─
   Tracks: Which message is the context boundary for each chat
   Used by: Toggle logic to know if context is on/off
```

---

## 🚀 IMPLEMENTATION PHASES

### Phase 1: Core Feature (Days 1-2)
**Task**: Build toggle chat→context functionality
- Create ProjectChatContext table
- Add service methods
- Create 2 new API endpoints
- Write 8 test cases

**Deliverable**: AC5 complete + passing tests

### Phase 2: Ask Mode Validation (Day 1.5)
**Task**: Add mode-aware project creation & response filtering
- Skip journey validation for Ask Mode
- Filter journey actions from responses
- Ensure type tracking

**Deliverable**: AC3, AC10 complete + passing tests

### Phase 3: Observability (Hours 2)
**Task**: Add audit logging
- Record Ask Mode conversions
- Capture metadata

**Deliverable**: AC11 complete

### Phase 4: Testing & Validation (Days 2-3)
**Task**: Comprehensive testing
- Unit tests (service layer)
- Integration tests (with EM)
- End-to-end tests (full workflow)
- Load testing

**Deliverable**: 23+ test cases passing, production ready

---

## 🔍 KEY TECHNICAL DECISIONS

### 1. Why ProjectChatContext Table?
- **Why not just track in ProjectContext?**
  - Because one ProjectContext can exist without toggle (manually added)
  - We need to track which MESSAGE in chat is the boundary
  - Multiple chats in same project need independent boundaries
- **Why is_active field for soft delete?**
  - Audit trail: can see when user toggled on/off
  - Undoing doesn't lose history

### 2. Why Format as String for EM?
- **Why not pass JSON?**
  - EM prefers natural language for better semantic matching
  - Formatted text preserves conversation flow for EM to analyze
  - Easier for humans to review in audit logs
- **Include timestamps?**
  - Yes: helps EM understand conversation chronology
  - No metadata bloat: just TIME and ROLE labels

### 3. Why Continue Session, Don't Reload?
- **User experience:** No interruption, seamless continuation
- **Simplicity:** Session state already preserved in DB
- **Correctness:** New project context is in EM, doesn't affect current chat

---

## ⚠️ EDGE CASES & GOTCHAS

### 1. Multiple Toggles Same Chat
```
Timeline:
[Msg 1] [Msg 2] [Msg 3] [Msg 4] [Msg 5]

User toggles Msg 3 ← context = Msg1-3 (context_id: C1)
User toggles Msg 4 ← context = Msg1-4 (context_id: C2, C1 unlinked)
User toggles Msg 2 ← context = Msg1-2 (context_id: C3, C2 unlinked)
```
**Solution**: ProjectChatContext UNIQUE(project_id, chat_id) ensures only one active

### 2. Delete Chat Session After Project Created
```
Project created with chat_session_id = S1
Later: User deletes chat S1

What happens?
- ProjectChatContext has FK to chat_id (CASCADE DELETE on chat_id)
- ProjectContext still exists (no CASCADE on context_id in PCC)
- User loses context but project still valid
```
**Is this correct?** Probably yes—project is independent of chat session

### 3. One Message Used Multiple Chats' Context?
```
Project has:
- Chat A (boundary: Msg A3)
- Chat B (boundary: Msg B5)

Both contexts in same project, independent boundaries
```
**Solution**: ProjectChatContext UNIQUE(project_id, chat_id) allows this ✅

### 4. Artifact URLs After Project Binding
```
Artifact created in Ask Mode session before project created
Later: Session converted to project
User tries to download artifact

Does presigned URL still work?
```
**Answer**: YES—presigned URLs include bucket + path, not chat vs project
**Verify**: GET /v1/artifact/presigned-url with project_id param works

---

## 📈 EFFORT ESTIMATE BREAKDOWN

| Component | Hours | Risk | Notes |
|---|---|---|---|
| DB Schema | 0.5 | Low | Straightforward model |
| Service Layer | 4 | Low | Clear business logic |
| API Endpoints | 3 | Low | Standard REST patterns |
| Ask Mode Validation | 2 | Medium | Mode detection logic |
| Response Filtering | 1.5 | Medium | SSE payload building |
| Audit Logging | 1 | Low | Straightforward logging |
| Testing | 9 | Medium | Multiple integration points |
| **TOTAL** | **21h** | - | **~3-4 days** |

**Buffer**: Add 20-30% for unknowns = **4-5 days actual**

---

## ✅ SIGN-OFF CHECKLIST

Before marking RIAI-4849 as "Ready for Development":

- [ ] All 11 ACs clearly mapped to implementation
- [ ] No ambiguity on "toggle" behavior (AC5)
- [ ] Ask Mode vs Agent Mode distinction clear for team
- [ ] DB schema changes reviewed & approved
- [ ] Enterprise Memory integration tested locally
- [ ] Response filtering approach finalized
- [ ] Team understands 2-phase approach (core feature + enhancements)

---

## 📚 REFERENCE DOCUMENTS

- **Detailed Analysis**: `/memories/session/ask-mode-conversion-analysis.md`
- **Implementation Checklist**: `./RIAI-4849-Implementation-Checklist.md`
- **Backend Codebase**: `backend/src/app/`
  - Key files: `project_service_new.py`, `streaming_event_handlers.py`, `chat_service.py`

---

**Generated**: May 20, 2026  
**For**: RIAI-4849 - Convert Ask Mode Session to Project  
**Status**: Ready for Development Planning
