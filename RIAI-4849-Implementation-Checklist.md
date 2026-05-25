# RIAI-4849: Ask Mode Session-to-Project Conversion
## Backend Implementation Checklist

**Document Date**: May 20, 2026  
**Status**: Analysis Complete - Ready for Implementation Planning  
**Estimated Effort**: 4-5 days (including testing)

---

## QUICK REFERENCE: API CHANGES NEEDED

### 🟢 Already Implemented (9 APIs)
```
✅ POST /v1/projects (with chat_session_id)
✅ PUT /v1/chat-sessions/{chat_id}
✅ GET /v1/chat-sessions/{chat_id}
✅ GET /v1/chat-sessions/{chat_id}/messages
✅ GET /v1/chat-sessions
✅ POST /v1/projects/{id}/context
✅ GET /v1/projects/{id}/context
✅ PUT /v1/projects/context/{context_id}
✅ GET /v1/artifact/presigned-url
```

### 🔴 Needs Implementation (2 NEW APIs)
```
❌ POST /v1/projects/{id}/context/from-chat/{chat_id}/{msg_id}  [PRIORITY 1]
❌ DELETE /v1/projects/{id}/context/from-chat/{chat_id}        [PRIORITY 1]
```

### 🟡 Needs Enhancement (3 APIs)
```
⚠️  POST /v1/projects - Add Ask Mode validation (no journey required)
⚠️  Response Builders - Filter journey actions in Ask Mode
⚠️  Project Auditing - Log Ask Mode session conversions
```

---

## IMPLEMENTATION BREAKDOWN

### PHASE 1: Core APIs (Days 1-2) 🟥
#### Toggle Chat Messages to Project Context
**Why**: Fulfills AC5 - User can promote chat history to project context at any point

| Task | File | Effort | Details |
|------|------|--------|---------|
| Add ProjectChatContext table | `backend/src/app/db/models.py` | 0.5h | Tracks message boundary for each chat in project |
| Create service layer | `backend/src/app/services/project_context_service.py` | 4h | Fetch message range, format, submit to EM, create context |
| POST endpoint | `backend/src/app/api/v1/project_context.py` | 2h | Handle toggle-on action |
| DELETE endpoint | `backend/src/app/api/v1/project_context.py` | 1.5h | Handle toggle-off / update boundary |
| **Subtotal** | - | **7.5h** | - |

**Key Logic**:
```python
# Pseudocode
def toggle_chat_to_context(project_id, chat_id, message_id):
    # 1. Fetch all messages from chat start to boundary
    messages = get_messages_for_chat(
        chat_id=chat_id,
        up_to_message_id=message_id
    )
    
    # 2. Format as context (preserve roles)
    context_text = format_chat_history(messages)
    
    # 3. Submit to Enterprise Memory
    ingestion_id = submit_to_em(context_text)
    
    # 4. Create ProjectContext + ProjectChatContext records
    context_id = create_project_context(
        project_id=project_id,
        content=context_text,
        ingestion_id=ingestion_id
    )
    
    # 5. Track boundary
    upsert_project_chat_context(
        project_id=project_id,
        chat_id=chat_id,
        boundary_message_id=message_id,
        context_id=context_id,
        is_active=True
    )
    
    return context_id
```

---

### PHASE 2: Ask Mode Validation (Day 1-2) 🟠
#### Mode-Aware Project Creation & Response Building

| Task | File | Effort | Details |
|------|------|--------|---------|
| Add Ask Mode mode validation | `backend/src/app/services/project_service_new.py` | 2h | Skip journey validation if Ask Mode |
| Filter journey actions from responses | `backend/src/app/helpers/streaming_event_handlers.py` | 1.5h | Remove journey-specific controls from SSE |
| Ensure ChatSession type tracking | `backend/src/app/services/chat_service.py` | 1h | Verify type='ask' on Ask Mode sessions |
| **Subtotal** | - | **4.5h** | - |

**Code Changes**:
```python
# In project_service_new.py
def create_project(..., chat_session_id=None):
    # ... existing code ...
    
    if chat_session_id:
        chat_session = get_chat_session(chat_session_id)
        
        # NEW: Allow Ask Mode projects without journey
        if chat_session.mode != 'ask':
            validate_journey_exists(chat_session)
    
    # ... rest of creation ...
```

```python
# In streaming_event_handlers.py
def build_response_for_ask_mode(stream_chunk, is_ask_mode):
    payload = {
        "content": stream_chunk.content,
        "canvas": build_canvas(stream_chunk),
        # NEW: Only include if NOT ask mode
        "journey_actions": [] if is_ask_mode else build_journey_actions(),
        "journey_config": None if is_ask_mode else build_journey_config()
    }
    return payload
```

---

### PHASE 3: Audit & Activity Logging (Hours 0.5-1) 🟡
#### Recording Project Creation Events

| Task | File | Effort | Details |
|------|------|--------|---------|
| Add audit entry | `backend/src/app/services/project_service_new.py` or audit service | 1h | Log project creation from Ask Mode session |
| **Subtotal** | - | **1h** | - |

**Entry Format**:
```python
{
    "project_id": "...",
    "action_type": "project_created",
    "source": "ask_mode_session_conversion",
    "actor": user_id,
    "timestamp": ISO8601,
    "metadata": {
        "source_chat_session_id": chat_session_id,
        "source_mode": "ask",
        "messages_preserved": message_count,
        "artifacts_preserved": artifact_count
    }
}
```

---

### PHASE 4: Testing & Validation (Days 2-3) 🧪
#### Comprehensive Test Coverage

| Area | Test Cases | Effort |
|------|-----------|--------|
| Toggle Chat→Context | 8 cases | 3h |
| Ask Mode Validation | 5 cases | 2h |
| Response Filtering | 4 cases | 1.5h |
| End-to-End Conversion | 6 cases | 2.5h |
| **Subtotal** | **23 test cases** | **9h** |

**Critical Test Cases**:
```
✓ Create project from Ask Mode session without journey
✓ Toggle first message to context
✓ Toggle middle message to context (previous context removed)
✓ Toggle last message to context
✓ Untoggle context (remove from project)
✓ Artifact presigned URLs work after project binding
✓ Journey actions NOT in response during Ask Mode
✓ Journey actions PRESENT in response after mode switch to Agent
✓ Multiple chats in one project, each with independent context boundaries
✓ Activity log captures conversion event correctly
```

---

## DETAILED IMPLEMENTATION PLAN

### Implementation Task 1: Database Schema
**File**: `backend/src/app/db/models.py`  
**Time**: 30 minutes

**Add Model**:
```python
class ProjectChatContext(db.Model):
    __tablename__ = 'project_chat_context'
    
    id = db.Column(UUID, primary_key=True, default=uuid4)
    project_id = db.Column(UUID, ForeignKey('project.project_id', ondelete='CASCADE'), nullable=False)
    chat_id = db.Column(UUID, ForeignKey('chat_session.chat_id', ondelete='CASCADE'), nullable=False)
    boundary_message_id = db.Column(UUID, ForeignKey('conversation_history.message_id', ondelete='CASCADE'), nullable=False)
    context_id = db.Column(UUID, ForeignKey('project_context.context_id', ondelete='SET NULL'), nullable=True)
    
    is_active = db.Column(db.Boolean, default=True)
    messages_included = db.Column(db.Integer, nullable=False)
    
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    __table_args__ = (
        db.UniqueConstraint('project_id', 'chat_id', name='uq_project_chat_boundary'),
        db.UniqueConstraint('project_id', 'context_id', name='uq_project_context_one_per_project'),
    )
```

---

### Implementation Task 2: Service Layer
**File**: `backend/src/app/services/project_context_service.py`  
**Time**: 4 hours

**Add Methods**:
```python
class ProjectContextService:
    
    def add_chat_history_to_context(
        self,
        project_id: UUID,
        chat_id: UUID,
        boundary_message_id: UUID,
        include_artifacts: bool = True
    ) -> dict:
        """
        Promote chat history from session start to boundary_message_id
        as project context.
        """
        # 1. Get all messages up to boundary
        messages = ChatService.get_messages_for_chat(
            chat_id=chat_id,
            up_to_message_id=boundary_message_id,
            include_boundary=True
        )
        
        # 2. Remove any previous context for this chat
        self._remove_previous_chat_context(project_id, chat_id)
        
        # 3. Format messages with roles for clarity
        formatted_content = self._format_chat_history(messages, include_artifacts)
        
        # 4. Submit to Enterprise Memory
        ingestion_response = self.em_client.ingest_content(
            project_id=ProjectService.get_em_project_id(project_id),
            content=formatted_content,
            source_type='ask_mode_chat_history',
            metadata={
                'chat_id': str(chat_id),
                'boundary_message_id': str(boundary_message_id),
                'message_count': len(messages)
            }
        )
        
        # 5. Create ProjectContext record
        context = self._create_project_context(
            project_id=project_id,
            title=f"Chat History (up to {messages[-1].created_at.isoformat()[:10]})",
            content=formatted_content,
            ingestion_id=ingestion_response['ingestion_id'],
            source_type='chat_history'
        )
        
        # 6. Track boundary in ProjectChatContext
        pcc = ProjectChatContext(
            project_id=project_id,
            chat_id=chat_id,
            boundary_message_id=boundary_message_id,
            context_id=context.context_id,
            is_active=True,
            messages_included=len(messages)
        )
        db.session.add(pcc)
        db.session.commit()
        
        return {
            'context_id': str(context.context_id),
            'project_id': str(project_id),
            'chat_id': str(chat_id),
            'messages_included': len(messages),
            'ingestion_id': ingestion_response['ingestion_id'],
            'is_active': True
        }
    
    def remove_chat_context(self, project_id: UUID, chat_id: UUID) -> dict:
        """Remove chat history from project context."""
        pcc = ProjectChatContext.query.filter_by(
            project_id=project_id,
            chat_id=chat_id
        ).first()
        
        if not pcc or not pcc.is_active:
            raise ValueError("No active chat context found")
        
        # Mark as inactive (soft delete for audit trail)
        pcc.is_active = False
        pcc.context_id = None  # Unlink from ProjectContext if desired
        db.session.commit()
        
        return {
            'success': True,
            'context_id': str(pcc.context_id) if pcc.context_id else None,
            'removed_at': datetime.utcnow().isoformat()
        }
    
    def _format_chat_history(self, messages: list, include_artifacts: bool) -> str:
        """Format messages into readable context for EM ingestion."""
        formatted_lines = []
        
        for msg in messages:
            role_label = msg.role.upper()
            timestamp = msg.created_at.isoformat()[:16]  # YYYY-MM-DDTHH:MM
            
            formatted_lines.append(f"[{timestamp}] {role_label}:")
            formatted_lines.append(msg.content)
            
            if include_artifacts and msg.document_path:
                formatted_lines.append(f"  [Artifact: {msg.document_path}]")
            
            formatted_lines.append("")
        
        return "\n".join(formatted_lines)
```

---

### Implementation Task 3: API Endpoints
**File**: `backend/src/app/api/v1/project_context.py`  
**Time**: 2-3 hours

**Add Endpoints**:
```python
@project_context_bp.route('/projects/<project_id>/context/from-chat/<chat_id>/<message_id>', methods=['POST'])
@validate_auth_token
def toggle_chat_to_context(project_id, chat_id, message_id):
    """
    AC5: Add chat history from session start to boundary message as project context.
    """
    try:
        project_id = UUID(project_id)
        chat_id = UUID(chat_id)
        message_id = UUID(message_id)
        
        # Validate user owns project and chat
        ProjectService.validate_access(project_id, g.user_id)
        ChatService.validate_access(chat_id, g.user_id)
        
        # Add context
        result = ProjectContextService.add_chat_history_to_context(
            project_id=project_id,
            chat_id=chat_id,
            boundary_message_id=message_id,
            include_artifacts=request.json.get('include_artifacts', True)
        )
        
        return jsonify(result), 201
    
    except ValueError as e:
        return jsonify({'error': str(e)}), 400
    except Exception as e:
        logger.exception(f"Error toggling chat context: {e}")
        return jsonify({'error': 'Internal server error'}), 500


@project_context_bp.route('/projects/<project_id>/context/from-chat/<chat_id>', methods=['DELETE'])
@validate_auth_token
def untoggle_chat_context(project_id, chat_id):
    """
    AC5: Remove chat history from project context or update to different boundary.
    """
    try:
        project_id = UUID(project_id)
        chat_id = UUID(chat_id)
        
        # Validate access
        ProjectService.validate_access(project_id, g.user_id)
        ChatService.validate_access(chat_id, g.user_id)
        
        # Remove context
        result = ProjectContextService.remove_chat_context(project_id, chat_id)
        
        return jsonify(result), 200
    
    except ValueError as e:
        return jsonify({'error': str(e)}), 404
    except Exception as e:
        logger.exception(f"Error removing chat context: {e}")
        return jsonify({'error': 'Internal server error'}), 500
```

---

### Implementation Task 4: Ask Mode Validation
**File**: `backend/src/app/services/project_service_new.py`  
**Time**: 1-2 hours

**Enhance Project Creation**:
```python
def create_project(
    self,
    general_info: ProjectGeneralInfo,
    context_info: ProjectContextInfo,
    team_members: ProjectTeamInfo,
    policies: ProjectPoliciesInfo,
    chat_session_id: Optional[UUID] = None,
    user_id: UUID = None
) -> Tuple[UUID, str, List]:
    """
    AC3: Allow Ask Mode sessions without journey requirement.
    """
    
    # ... existing validation ...
    
    # NEW: If binding to chat session, check if Ask Mode
    if chat_session_id:
        chat_session = ChatService.get_chat_session(chat_session_id)
        
        # Skip journey validation for Ask Mode
        if chat_session.mode != 'ask' and not self._has_journey(chat_session_id):
            raise ValueError("Non-Ask Mode sessions require a journey to convert")
    
    # ... rest of creation (unchanged) ...
    
    # Create project as before
    project = Project(
        project_id=uuid4(),
        project_name=general_info.project_name,
        # ... other fields ...
        chat_session_id=chat_session_id  # Link originating session
    )
    
    # NEW: Log conversion for Ask Mode
    if chat_session_id and chat_session.mode == 'ask':
        self._audit_log_project_creation(
            project_id=project.project_id,
            source='ask_mode_session',
            chat_session_id=chat_session_id,
            actor_id=user_id
        )
    
    db.session.add(project)
    db.session.commit()
    
    # ... initialization (EM, etc) ...
    
    return project.project_id, em_project_id, [chat_session]
```

---

### Implementation Task 5: Response Filtering for Ask Mode
**File**: `backend/src/app/helpers/streaming_event_handlers.py`  
**Time**: 1-2 hours

**Filter Journey Actions**:
```python
def build_response_payload_with_mode_awareness(
    chunk_data,
    is_ask_mode: bool,
    request_context
) -> dict:
    """
    AC10: Remove journey-specific icons and actions in Ask Mode.
    """
    
    base_response = {
        "content": chunk_data.get('content', ''),
        "canvas": build_ask_mode_canvas_sse(chunk_data) if is_ask_mode else None,
        "metadata": chunk_data.get('metadata', {})
    }
    
    # Only include journey actions if NOT in Ask Mode
    if not is_ask_mode:
        base_response.update({
            "journey_save": build_journey_save_action(),
            "journey_config": build_journey_config_controls(),
            "journey_icons": inject_journey_icons(chunk_data)
        })
    
    return base_response
```

---

## ACCEPTANCE CRITERIA MAPPING

| AC | Requirement | Implementation | Status |
|---|---|---|---|
| AC1 | Initiate conversion from Ask Mode | UI + POST /v1/projects endpoint | ✅ API exists; verify request flow |
| AC2 | Project setup follows standard behavior | project_service_new.py | ✅ Exists |
| AC3 | Project created without journey | Add mode check in project_service_new.py | 🟡 NEW logic |
| AC4 | Session content preserved | ChatService.get_messages + artifact APIs | ✅ Exists |
| AC5 | Toggle chat to project context | NEW POST/DELETE endpoints + service | 🔴 NEW |
| AC6 | Cancel without conversion | Existing project setup behavior | ✅ Exists |
| AC7 | Session bound to project | POST /v1/projects (existing) | ✅ Exists |
| AC8 | Context continuity | Chat service + EM integration | ✅ Exists |
| AC9 | Project/session visibility | Project query APIs | ✅ Exists |
| AC10 | No journey icons in Ask Mode | Filter in streaming handlers | 🟡 NEW logic |
| AC11 | Activity log entry | ProjectAuditLog service | 🟡 NEW logic |

---

## DEPLOYMENT CHECKLIST

Before deploying to production:

- [ ] Database migration created and tested locally
- [ ] ProjectChatContext model added to ORM
- [ ] Service layer unit tests passing (20+ test cases)
- [ ] Integration tests with Enterprise Memory passing
- [ ] Presigned URLs still work for artifacts in project context
- [ ] Activity log includes all conversion events
- [ ] Journey actions filtered from Ask Mode responses
- [ ] Backwards compatibility: existing projects still work
- [ ] Load testing: context creation under concurrent load
- [ ] Security review: project access controls validated
- [ ] Documentation updated for new endpoints
- [ ] Frontend ready with toggle UI implementations

---

## SUMMARY

**Total Backend Effort**: 4-5 days  
**Critical Path**: 
1. Toggle Context APIs (Phase 1) - 7.5 hours
2. Ask Mode Validation (Phase 2) - 4.5 hours  
3. Testing (Phase 4) - 9 hours
4. Minor logging/auditing - 1 hour

**API Changes**:
- 2 NEW endpoints required
- 3 existing endpoints need enhancement/verification
- 0 endpoints to remove

**Database Changes**:
- 1 NEW table (ProjectChatContext)
- 0 existing tables modified

See `/memories/session/ask-mode-conversion-analysis.md` for detailed specifications.
