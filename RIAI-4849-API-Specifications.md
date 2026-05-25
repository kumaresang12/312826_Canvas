# RIAI-4849 Detailed API Specifications
## OpenAPI 3.0 Format

---

## EXISTING APIS (Already Implemented - Verify These Work)

### 1. Create Project from Chat Session
```
POST /v1/projects
Content-Type: multipart/form-data

REQUEST:
  general_info (FormData):
    project_name (string, required): Name of project
    description (string, optional): Project description
  
  context_info (FormData, optional):
    context_type (string): Type of context
  
  team_members (FormData, optional):
    members (array): Team member details
  
  policies (FormData, optional):
    policy_id (string): Policy reference
  
  chat_session_id (FormData, optional):
    value (UUID): Session to bind to project
    
  [NEW - TO ADD]:
    convert_mode (FormData, optional):
    value (string): 'ask_mode' | 'agent_mode' | 'plan_mode'

RESPONSE 201:
  {
    "project_id": "550e8400-e29b-41d4-a716-446655440000",
    "em_project_id": "em_proj_abc123",
    "chat_sessions": [
      {
        "chat_id": "550e8400-e29b-41d4-a716-446655440001",
        "title": "Ask Mode Session",
        "type": "ask",
        "is_originating_session": true,
        "created_at": "2026-05-20T10:30:00Z",
        "last_activity_at": "2026-05-20T11:45:00Z"
      }
    ]
  }

VALIDATION RULES:
  ✅ chat_session_id must exist & belong to user
  ✅ User must have project creation permissions
  ✅ Tenant defaults must exist
  [NEW] ✅ If mode='ask', skip journey requirement validation
  [NEW] ✅ Log project creation event to ActivityLog
```

---

### 2. Bind Chat Session to Project (Post-Creation)
```
PUT /v1/chat-sessions/{chat_id}
Content-Type: application/json

PATH PARAMETERS:
  chat_id (UUID, required): Session ID

REQUEST BODY:
  {
    "project_id": "550e8400-e29b-41d4-a716-446655440000",
    "status": "bound"
  }

RESPONSE 200:
  {
    "chat_id": "550e8400-e29b-41d4-a716-446655440001",
    "project_id": "550e8400-e29b-41d4-a716-446655440000",
    "status": "bound",
    "updated_at": "2026-05-20T12:00:00Z"
  }

USE CASE:
  Alternative method to bind session if not provided during creation.
  (Allows create project without session, then bind session later)
```

---

### 3. Get Chat Session Details
```
GET /v1/chat-sessions/{chat_id}

PATH PARAMETERS:
  chat_id (UUID, required): Session ID

QUERY PARAMETERS:
  include_metadata (boolean, optional): Include full metadata

RESPONSE 200:
  {
    "chat_id": "550e8400-e29b-41d4-a716-446655440001",
    "title": "My Ask Mode Session",
    "project_id": "550e8400-e29b-41d4-a716-446655440000",
    "user_id": "550e8400-e29b-41d4-a716-446655440002",
    "tenant_id": "550e8400-e29b-41d4-a716-446655440003",
    "type": "ask",
    "mode": "ask",
    "status": "active",
    "created_at": "2026-05-20T10:00:00Z",
    "last_activity_at": "2026-05-20T11:45:00Z",
    "message_count": 15,
    "session_metadata": {
      "last_mode": "ask",
      "is_originating_session": true
    }
  }
```

---

### 4. Get Conversation History
```
GET /v1/chat-sessions/{chat_id}/messages

PATH PARAMETERS:
  chat_id (UUID, required): Session ID

QUERY PARAMETERS:
  limit (integer, optional, default: 50): Messages per page
  offset (integer, optional, default: 0): Pagination offset
  from_message_id (UUID, optional): Start from specific message

RESPONSE 200:
  {
    "messages": [
      {
        "message_id": "550e8400-e29b-41d4-a716-446655440010",
        "chat_id": "550e8400-e29b-41d4-a716-446655440001",
        "project_id": "550e8400-e29b-41d4-a716-446655440000",
        "role": "user",
        "content": "Can you analyze this data?",
        "mode": "ask",
        "source": "user",
        "type": "chat_message",
        "created_at": "2026-05-20T10:30:00Z",
        "model_used": "gpt-4",
        "token_count": 24,
        "metadata": {
          "ip": "...",
          "user_agent": "..."
        }
      },
      {
        "message_id": "550e8400-e29b-41d4-a716-446655440011",
        "chat_id": "550e8400-e29b-41d4-a716-446655440001",
        "project_id": "550e8400-e29b-41d4-a716-446655440000",
        "role": "assistant",
        "content": "Here's the analysis: ...",
        "mode": "ask",
        "source": "assistant",
        "type": "chat_message",
        "created_at": "2026-05-20T10:35:00Z",
        "minio_bucket": "canvas-outputs",
        "document_path": "asks/analysis-2026-05-20.md",
        "model_used": "gpt-4",
        "token_count": 1250
      }
    ],
    "total_count": 42,
    "has_more": true
  }

IMPORTANT FIELDS for AC4 (Preservation):
  - content: Full message text (preserves chat history)
  - minio_bucket + document_path: Artifact references
  - mode: Tracks which mode message came from
  - type: Distinguishes chat_message vs artifact
```

---

### 5. List User's Chat Sessions
```
GET /v1/chat-sessions

QUERY PARAMETERS:
  status (string, optional): "active" | "archived" | "all"
  project_id (UUID, optional): Filter by project
  limit (integer, optional, default: 20): Per page
  offset (integer, optional, default: 0): Pagination

RESPONSE 200:
  {
    "sessions": [
      {
        "chat_id": "550e8400-e29b-41d4-a716-446655440001",
        "title": "My Ask Mode Session",
        "type": "ask",
        "status": "active",
        "project_id": "550e8400-e29b-41d4-a716-446655440000",
        "created_at": "2026-05-20T10:00:00Z",
        "last_activity_at": "2026-05-20T11:45:00Z"
      }
    ],
    "total_count": 12,
    "has_more": false
  }
```

---

### 6. Add Context to Project (Manual)
```
POST /v1/projects/{project_id}/context
Content-Type: multipart/form-data

PATH PARAMETERS:
  project_id (UUID, required): Project ID

REQUEST:
  context_title (string, required): Context title
  context_description (string, optional): Description
  files (multipart, optional): Documents to attach
  tags (array, optional): Context tags
  context_type (string, optional): "document" | "artifact" | "custom"

RESPONSE 201:
  {
    "context_id": "550e8400-e29b-41d4-a716-446655440020",
    "project_id": "550e8400-e29b-41d4-a716-446655440000",
    "context_title": "Requirements Document",
    "context_description": "Q1 requirements",
    "ingestion_id": "em_ing_xyz789",
    "status": "completed",
    "created_at": "2026-05-20T12:00:00Z"
  }

USE CASE:
  Users can manually add context (documents, artifacts)
  This is in addition to the new "toggle chat to context" feature
```

---

### 7. List Project Contexts
```
GET /v1/projects/{project_id}/context

PATH PARAMETERS:
  project_id (UUID, required): Project ID

QUERY PARAMETERS:
  limit (integer, optional, default: 20): Per page
  offset (integer, optional, default: 0): Pagination

RESPONSE 200:
  {
    "contexts": [
      {
        "context_id": "550e8400-e29b-41d4-a716-446655440020",
        "context_title": "Chat History (up to 2026-05-20)",
        "context_description": "Messages from Ask Mode session",
        "context_type": "chat_history",
        "attachments": [],
        "ingestion_id": "em_ing_xyz789",
        "status": "completed",
        "created_at": "2026-05-20T12:10:00Z"
      },
      {
        "context_id": "550e8400-e29b-41d4-a716-446655440021",
        "context_title": "Requirements Document",
        "context_description": "Q1 requirements",
        "context_type": "document",
        "attachments": [
          {
            "filename": "requirements.pdf",
            "size": 524288,
            "uploaded_at": "2026-05-20T11:00:00Z"
          }
        ],
        "ingestion_id": "em_ing_abc123",
        "status": "completed",
        "created_at": "2026-05-20T12:00:00Z"
      }
    ],
    "total_count": 2
  }
```

---

### 8. Get Artifact Presigned URL
```
GET /v1/artifact/presigned-url

QUERY PARAMETERS:
  chat_id (UUID, required): Chat session ID
  project_id (UUID, optional): Project ID (for context)
  bucket_name (string, required): S3/MinIO bucket
  document_path (string, required): Path to artifact

RESPONSE 200:
  {
    "presigned_url": "https://s3.aws.example.com/canvas-outputs/asks/analysis.md?X-Amz-Credentials=...",
    "expiration": "2026-05-20T13:10:00Z",
    "mime_type": "text/markdown"
  }

VALIDATION:
  ✅ User must own chat_id (and project_id if provided)
  ✅ artifact must exist at bucket_name/document_path
  ✅ Signed URL expires after 1 hour
```

---

### 9. Get Project Details with Sessions
```
GET /v1/projects/{project_id}

PATH PARAMETERS:
  project_id (UUID, required): Project ID

RESPONSE 200:
  {
    "project_id": "550e8400-e29b-41d4-a716-446655440000",
    "project_name": "My Data Analysis Project",
    "description": "Convert Ask Mode session to project",
    "created_at": "2026-05-20T12:00:00Z",
    "em_project_id": "em_proj_abc123",
    "chat_sessions": [
      {
        "chat_id": "550e8400-e29b-41d4-a716-446655440001",
        "title": "Ask Mode Session",
        "is_originating_session": true,
        "type": "ask",
        "created_at": "2026-05-20T10:00:00Z",
        "last_activity_at": "2026-05-20T11:45:00Z",
        "message_count": 15
      }
    ],
    "context": [
      "550e8400-e29b-41d4-a716-446655440020",
      "550e8400-e29b-41d4-a716-446655440021"
    ],
    "team_members": [...],
    "policies": {...}
  }
```

---

## NEW APIS (MUST IMPLEMENT FOR AC5)

### ⭐ 10. Toggle Chat Boundary Message as Project Context
```
POST /v1/projects/{project_id}/context/from-chat/{chat_id}/{message_id}
Content-Type: application/json

PURPOSE:
  Add all chat messages from session start to specified boundary message
  as project context (for use in Enterprise Memory augmentation)

  AC5: When the user toggles the context action on a chat message,
       all conversation content from the start of the session up to 
       and including that message is added to the Project Context

PATH PARAMETERS:
  project_id (UUID, required): Target project
  chat_id (UUID, required): Chat session
  message_id (UUID, required): Boundary message (inclusive)

REQUEST BODY:
  {
    "include_artifacts": true,
    "context_title": "Chat History (up to Message 15)"
  }

RESPONSE 201:
  {
    "context_id": "550e8400-e29b-41d4-a716-446655440022",
    "project_id": "550e8400-e29b-41d4-a716-446655440000",
    "chat_id": "550e8400-e29b-41d4-a716-446655440001",
    "boundary_message_id": "550e8400-e29b-41d4-a716-446655440015",
    "messages_included": 15,
    "ingestion_id": "em_ing_chat_xyz789",
    "is_active": true,
    "created_at": "2026-05-20T12:30:00Z"
  }

PROCESSING FLOW:
  1. Validate:
     - project_id exists & user owns it
     - chat_id exists & belongs to project
     - message_id exists in chat_id
     - message_id.created_at <= now (can't toggle future messages)
  
  2. Fetch messages:
     - SELECT * FROM conversation_history
       WHERE chat_id = {chat_id}
       AND created_at <= {message_id.created_at}
       ORDER BY created_at ASC
  
  3. Format message(s) into readable text:
     ```
     [2026-05-20 10:30] USER: Can you analyze this data?
     [2026-05-20 10:35] ASSISTANT: Here's the analysis...
     [2026-05-20 10:40] USER: Can you expand?
     [2026-05-20 10:45] ASSISTANT: Of course...
     ```
  
  4. If include_artifacts=true, append artifact references:
     ```
     [Artifact: /asks/analysis.md]
     [Artifact: /asks/chart.png]
     ```
  
  5. Submit formatted content to Enterprise Memory:
     em.ingest_content(
       project_id=project.em_project_id,
       content=formatted_text,
       source_type='ask_mode_chat_history',
       metadata={chat_id, message_boundary}
     ) → returns ingestion_id
  
  6. Create/Update ProjectContext:
     - Check if ProjectChatContext already exists for (project_id, chat_id)
     - If YES: Delete old ProjectContext, create new one, update PCC
     - If NO: Create new ProjectContext, create new PCC
  
  7. Store in ProjectChatContext:
     - project_id, chat_id, boundary_message_id, context_id
     - messages_included count, is_active=true
     - Track created_at for audit
  
  8. Return metadata to frontend for toggle UI

EDGE CASES:
  • User toggles message 5, then message 10
    → Old context removed, new context created with msg 1-10
  
  • User toggles first message
    → Only that first message added to context
  
  • User toggles when context already active
    → Update boundary to new message
  
  • User removes toggle (see DELETE endpoint)
    → Context untoggled, can be toggled at different point later

ERROR RESPONSES:
  400 Bad Request:
    - message_id doesn't exist in chat_id
    - project_id not found
    - chat_id not found
  
  403 Forbidden:
    - user doesn't own project
    - user doesn't own chat session
  
  409 Conflict:
    - message_id from future (not yet created)
    - chat_id not bound to project_id
  
  500 Server Error:
    - Enterprise Memory ingestion failed
    - Database transaction rollback
```

---

### ⭐ 11. Remove/Update Chat Context Boundary
```
DELETE /v1/projects/{project_id}/context/from-chat/{chat_id}
Content-Type: application/json

PURPOSE:
  Toggle OFF the chat context boundary. Options:
  1. Remove context entirely
  2. Update boundary to different message (by specifying in request)

  AC5: Given the user toggles the action off or toggles a different message,
       then the previously added context is removed,
       and if a different message is toggled, the context is updated to that 
       new point in the conversation

PATH PARAMETERS:
  project_id (UUID, required): Target project
  chat_id (UUID, required): Chat session

REQUEST BODY (optional):
  {
    "new_boundary_message_id": "550e8400-e29b-41d4-a716-446655440012"
  }

RESPONSE 200:
  {
    "success": true,
    "action": "context_removed",
    "context_id": "550e8400-e29b-41d4-a716-446655440022",
    "previous_boundary": "550e8400-e29b-41d4-a716-446655440015",
    "removed_at": "2026-05-20T12:35:00Z"
  }

ALTERNATIVE RESPONSE (if new_boundary provided):
  {
    "success": true,
    "action": "context_updated",
    "context_id": "550e8400-e29b-41d4-a716-446655440023",
    "previous_boundary": "550e8400-e29b-41d4-a716-446655440015",
    "new_boundary": "550e8400-e29b-41d4-a716-446655440012",
    "messages_now_included": 12,
    "updated_at": "2026-05-20T12:35:00Z"
  }

PROCESSING FLOW:
  1. Validate:
     - project_id exists & user owns it
     - chat_id exists & belongs to project_id
     - ProjectChatContext exists & is_active=true
  
  2. If new_boundary_message_id provided:
     - Treat as UPDATE (call endpoint I internally)
     - Fetch messages 1 to new_boundary
     - Create new ProjectContext
     - Update ProjectChatContext with new boundary
  
  3. If no new_boundary_message_id:
     - Mark ProjectChatContext.is_active = false (soft delete)
     - Unlink context_id (or delete ProjectContext)
     - Return removed confirmation
  
  4. Return appropriate response

ERROR RESPONSES:
  400 Bad Request:
    - No active context for this chat
    - new_boundary_message_id doesn't exist
  
  403 Forbidden:
    - User doesn't own project/chat
  
  404 Not Found:
    - ProjectChatContext not found
    - Chat not bound to project
  
  500 Server Error:
    - EM ingestion failure
    - Database error
```

---

## RESPONSE FILTERING FOR ASK MODE (AC10)

### Streaming Response Structure
```
Current Response Format (all modes):
{
  "type": "content",
  "delta": {
    "content": "..."
  },
  "metadata": {
    "mode": "ask|agent",
    "model": "gpt-4"
  },
  "actions": {
    "journey_save": {...},
    "journey_config": {...},
    "mode_change": {...}
  },
  "ui_hints": {
    "show_journey_icons": true,
    "show_save_button": true
  }
}

CHANGE REQUIRED for Ask Mode:
{
  "type": "content",
  "delta": {
    "content": "..."
  },
  "metadata": {
    "mode": "ask",
    "model": "gpt-4"
  },
  "actions": {
    "journey_save": null,          ← Removed in Ask Mode
    "journey_config": null,        ← Removed in Ask Mode
    "mode_change": {...}           ← Keep (user can switch modes)
  },
  "ui_hints": {
    "show_journey_icons": false,   ← Must be false for Ask Mode
    "show_save_button": false,     ← Must be false for Ask Mode
    "show_construct_output": true
  }
}

FILTERING LOCATION:
  File: backend/src/app/helpers/streaming_event_handlers.py
  Function: _build_sse_payload() or similar
  
LOGIC:
  if request.mode == 'ask' or detected_mode == 'ask':
      response['actions']['journey_save'] = None
      response['actions']['journey_config'] = None
      response['ui_hints']['show_journey_icons'] = False
      response['ui_hints']['show_save_button'] = False
```

---

## ACTIVITY LOG ENTRY FOR ASK MODE CONVERSION (AC11)

### Log Structure
```
TABLE: project_audit_log (existing, verify structure)

ENTRY ON PROJECT CREATION FROM ASK MODE:
{
  "id": "550e8400-e29b-41d4-a716-446655440030",
  "project_id": "550e8400-e29b-41d4-a716-446655440000",
  "action_type": "project_created",
  "action_subtype": "ask_mode_session_conversion",
  "actor_id": "550e8400-e29b-41d4-a716-446655440002",
  "actor_type": "user",
  "timestamp": "2026-05-20T12:00:00Z",
  "status": "success",
  "details": {
    "source_chat_session_id": "550e8400-e29b-41d4-a716-446655440001",
    "source_mode": "ask",
    "messages_preserved": 15,
    "artifacts_preserved": 3,
    "em_project_id": "em_proj_abc123"
  },
  "metadata": {
    "tenant_id": "550e8400-e29b-41d4-a716-446655440003",
    "ip_address": "192.168.1.1",
    "user_agent": "Mozilla/5.0..."
  }
}

LOGGING LOCATION:
  File: backend/src/app/services/project_service_new.py
  When: During create_project() after successful creation
  
LOGIC:
  if chat_session_id and chat_session.mode == 'ask':
      audit_log.create(
          project_id=project.project_id,
          action_type='project_created',
          action_subtype='ask_mode_session_conversion',
          actor_id=user_id,
          timestamp=now(),
          details={
              'source_chat_session_id': chat_session_id,
              'source_mode': 'ask',
              'messages_preserved': get_message_count(chat_session_id),
              'artifacts_preserved': get_artifact_count(chat_session_id),
              'em_project_id': em_project_id
          }
      )
```

---

## SUMMARY TABLE

| Endpoint | Method | Exists? | Notes |
|----------|--------|---------|-------|
| `/v1/projects` | POST | ✅ YES | May need Ask Mode enhancement |
| `/v1/chat-sessions/{id}` | PUT | ✅ YES | Post-binding alternative |
| `/v1/chat-sessions/{id}` | GET | ✅ YES | Single session details |
| `/v1/chat-sessions/{id}/messages` | GET | ✅ YES | Chat history |
| `/v1/chat-sessions` | GET | ✅ YES | List sessions |
| `/v1/projects/{id}/context` | POST | ✅ YES | Manual context |
| `/v1/projects/{id}/context` | GET | ✅ YES | List contexts |
| `/v1/projects/{id}/context/{id}` | PUT | ✅ YES | Update context |
| `/v1/artifact/presigned-url` | GET | ✅ YES | Download artifacts |
| `/v1/projects/{id}` | GET | ✅ YES | Project details |
| `/v1/projects/{id}/context/from-chat/{cid}/{mid}` | POST | ❌ NEW | Toggle chat→context |
| `/v1/projects/{id}/context/from-chat/{cid}` | DELETE | ❌ NEW | Untoggle context |
| (Response Filtering) | - | ⚠️ PARTIAL | Filter in streaming |
| (Audit Logging) | - | ⚠️ VERIFY | Add Ask Mode entry |

---

Generated: May 20, 2026 | Status: Ready for Implementation
