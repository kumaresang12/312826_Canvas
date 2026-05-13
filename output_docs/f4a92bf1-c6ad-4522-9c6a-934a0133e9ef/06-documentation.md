# Functional Specification

This e-commerce platform integrates collaborative content and workflow management capabilities, enabling users to create, organize, and manage canvas-based projects with granular node-level editing and role-based access controls. The system serves six distinct user personas—Admins, Managers, Moderators, Support Agents, Authenticated Users, and Guests—each with tailored permissions for core functions including content approval, moderation, asset management, and customer support. Key business capabilities encompass shopping workflows (add to cart), content governance (approve content, moderation review), knowledge management (ask questions, browse answers), and administrative functions (assign roles, manage policies). The platform provides comprehensive audit tracking and content moderation workflows to ensure data integrity and compliance across all user interactions.

## Executive Summary
This e-commerce platform integrates collaborative content and workflow management capabilities, enabling users to create, organize, and manage canvas-based projects with granular node-level editing and role-based access controls. The system serves six distinct user personas—Admins, Managers, Moderators, Support Agents, Authenticated Users, and Guests—each with tailored permissions for core functions including content approval, moderation, asset management, and customer support. Key business capabilities encompass shopping workflows (add to cart), content governance (approve content, moderation review), knowledge management (ask questions, browse answers), and administrative functions (assign roles, manage policies). The platform provides comprehensive audit tracking and content moderation workflows to ensure data integrity and compliance across all user interactions.

Repository: /tmp/a2a-repo-NBmlhI
Generated from repository analysis using static code patterns and inferred semantics.

## Actors
- Admin
- Authenticated user
- Customer
- Guest user
- Manager
- Moderator
- Support Agent

## Business Capabilities
- Alembic Version Operations
- Answer Discovery Operations
- Artifact Operations
- Ask Mode Operations
- Ask Question Operations
- Assign Roles Operations
- Attachment Metadata Operations
- Attachment Schema Operations
- Audit Classification Operations
- Audit Event Operations
- Authentication
- Authentication Operations
- Base Operations
- Batch Context Operations
- Bedrock Operations
- Block Operations
- Browse Agent Operations
- Browse Alls Operations
- Browse Answers Operations
- Browse Archiveds Operations
- Browse Assets Operations
- Browse Assignees Operations
- Browse Blog Operations
- Browse Clients Operations
- Browse Contents Operations
- Browse Contexts Operations
- Browse Dbs Operations
- Browse Events Operations
- Browse Favorites Operations
- Browse Filters Operations
- Browse Industries Operations
- Browse Keycloak Operations
- Browse Marketplace Operations
- Browse Notifications Operations
- Browse Presigned Operations
- Browse Products Operations
- Browse Questions Operations
- Browse Readys Operations
- Browse Requests Operations
- Browse Roles Operations
- Browse Tags Operations
- Browse Tasks Operations
- Browse Team Operations
- Browse Templates Operations
- Browse Tools Operations
- Browse Topics Operations
- Browse Trees Operations
- Browse Types Operations
- Browse Unread Operations
- Browse V1s Operations
- Canva Operations
- Canvas Client Operations
- Canvas Engine Operations
- Canvas Event Operations
- Canvas Panel Operations
- Canvas Provider Operations
- Canvas State Operations
- Catalog Management
- Chat Request Operations
- Chat Session Operations
- Chat Stream Operations
- Chat Summary Operations
- Command Registry Operations
- Connection Operations
- Consumer Error Operations
- Content Management
- Context Attachment Operations
- Context Document Operations
- Conversation History Operations
- Conversation Message Operations
- Create And Operations
- Create Canva Operations
- Create Chat Operations
- Create Connection Operations
- Create Context Operations
- Create Create Operations
- Create Custom Operations
- Create Draft Operations
- Create Favorite Operations
- Create File Operations
- Create Generate Operations
- Create Invoke Operations
- Create Mark Operations
- Create Node Operations
- Create Operations
- Create Project Operations
- Create Request Operations
- Create Restore Operations
- Create Save Operations
- Create Stream Operations
- Create Task Operations
- Database Error Operations
- Document Attachment Operations
- Document Management
- Download Files Operations
- Early Access Operations
- Early Preview Operations
- Editor Sync Operations
- Error Detail Operations
- Error Operations
- Error Response Operations
- Exception Operations
- External Error Operations
- Extract Tenant Operations
- Fake Key Operations
- Fake Notification Operations
- Favorite Operations
- Favorite Request Operations
- Favorite Response Operations
- File Content Operations
- Files Operations
- Forbidden Error Operations
- Gemini Operations
- Generate Pptresponse Operations
- Git Lab Operations
- Health Response Operations
- Help Asset Operations
- Help Assets Operations
- Help Preview Operations
- Help Support Operations
- Help Thumbnail Operations
- Ihdebug Logger Operations
- Integration Hub Operations
- Invoke Tool Operations
- Journey Chat Operations
- Journey Create Operations
- Journey Draft Operations
- Journey Operations
- Journey Response Operations
- Journey Status Operations
- Journey Template Operations
- Journey Update Operations
- Journey Version Operations
- Kafka Consumer Operations
- Key Detail Operations
- Keycloak Admin Operations
- Llmaction Operations
- Llmclient Operations
- Log Operations
- Login Request Operations
- Manage Bookings Operations
- Manage Media Operations
- Manage Sessions Operations
- Manage Teams Operations
- Manage Users Operations
- Mark Notifications Operations
- Minio Client Operations
- Node Operations
- Node Registry Operations
- Not Found Operations
- Notification Attachment Operations
- Notification Attachments Operations
- Notification Consumer Operations
- Notification Create Operations
- Notification Detail Operations
- Notification Error Operations
- Notification Key Operations
- Notification List Operations
- Notification Operations
- Notification Publisher Operations
- Notifications & Preferences
- Notifications Operations
- Order Management
- Priority Operations
- Project Activity Operations
- Project Agent Operations
- Project Attachment Operations
- Project Audit Operations
- Project Chat Operations
- Project Client Operations
- Project Context Operations
- Project Create Operations
- Project Dropdown Operations
- Project Entity Operations
- Project Industry Operations
- Project List Operations
- Project Operations
- Project Request Operations
- Project Response Operations
- Project Role Operations
- Project Team Operations
- Project Update Operations
- Project User Operations
- Project Version Operations
- Public Operations
- Publish Error Operations
- Question And Operations
- Real Time Operations
- Reject Flagged Operations
- Reporting & Analytics
- Request Context Operations
- Scheduling
- Search & Discovery
- Send Message Operations
- Serialization Error Operations
- Settings Operations
- Smoke Test Operations
- Sort Order Operations
- Source Product Operations
- Step Activity Operations
- Step History Operations
- Task Update Operations
- Template Operations
- Tenant Operations
- Test Complete Operations
- Test Create Operations
- Test List Operations
- Test Worklist Operations
- Token Validate Operations
- Tools Operations
- Tree Entry Operations
- True Operations
- Unauthorized Error Operations
- Unread Count Operations
- Update Canva Operations
- Update Context Operations
- Update Draft Operations
- Update Edit Operations
- Update Node Operations
- Update Project Operations
- Update Read Operations
- Update Rename Operations
- Update Task Operations
- Update Unread Operations
- Upload Files Operations
- User Base Operations
- User Create Operations
- User Info Operations
- User Management
- User Operations
- User Response Operations
- Validation Error Operations
- View Agent Operations
- View Archived Operations
- View Audit Operations
- View Canva Operations
- View Context Operations
- View Conversations Operations
- View Draft Operations
- View Event Operations
- View History Operations
- View Notifications Operations
- View Question Operations
- View Summary Operations
- View Task Operations
- View Visualization Operations
- Visualization Create Operations
- Visualization List Operations
- Visualization Operations
- Visualization Response Operations
- Workflow & Approvals
- Worklist Assignee Operations
- Worklist Batch Operations
- Worklist Filters Operations
- Worklist Phase Operations
- Worklist Sort Operations
- Worklist Task Operations
- Worklist Test Operations
- Write Answer Operations

## Functional Workflows
### Alembic Version Operations
A user initiates alembic version operations activity. The system validates input and access context, executes business logic, and returns a user-facing outcome.

### Answer Discovery Operations
A user initiates answer discovery operations activity. The system validates input and access context, executes business logic, and returns a user-facing outcome.

### Artifact Operations
A user initiates artifact operations activity. The system validates input and access context, executes business logic, and returns a user-facing outcome.

### Ask Mode Operations
A user initiates ask mode operations activity. The system validates input and access context, executes business logic, and returns a user-facing outcome.

### Ask Question Operations
A user initiates ask question operations activity. The system validates input and access context, executes business logic, and returns a user-facing outcome.

### Assign Roles Operations
A user initiates assign roles operations activity. The system validates input and access context, executes business logic, and returns a user-facing outcome.


## Business Rules
- Authentication is required for protected user operations.
- Role-based or permission-based access control governs sensitive operations.
- Content or entity status directly controls visibility and accessibility to users.

## System Interactions
The platform coordinates user-facing features through API and component layers. Inferred interaction patterns follow standard web application design with frontend-to-service communication.

| Area | Observation |
| --- | --- |
| API Endpoints Detected | 93 |
| State Transitions Observed | 20 |
| Domain Entity Candidates | 229 |
| Component Files | 122 |
| Service Files | 25 |

## Assumptions and Open Questions
- Static analysis infers intent from naming patterns and structural evidence; runtime behavior may differ.
- Some routes or API-like constructs may originate from frontend navigation rather than backend services.
- Actor roles are inferred from evidence and may not capture all possible system users.
- Business capabilities are derived from keywords and patterns; manual review is recommended to validate domain accuracy.

## Gap Analysis
- **Incomplete capability coverage**: Only 12 documented capabilities listed against 93 API endpoints and 229 domain entities suggests significant undocumented features; 92 capabilities inferred with medium confidence lack explicit documentation validation
- **Weak flow evidence**: 7 flows rely on inferred entry mapping without direct route confirmation and 7 flows have only partial service-method evidence, indicating documentation may not reflect actual runtime behavior
- **Capability-to-endpoint mismatch**: High ratio of endpoints (93) to documented capabilities (12) suggests either documentation is severely incomplete or many endpoints serve undocumented or internal purposes not validated against code

## Technical Appendix
### Functional Module Overview
# Web Application Functional Module Overview

## Business-Readable Module Catalog

### **Build & Configuration Layer**
- **PostCSS Configuration** — Manages CSS post-processing pipeline
- **Tailwind Configuration** — Defines utility-first CSS framework settings with library integration
- **Vite Configuration** — Orchestrates build tooling, React plugin integration, and asset processing
- **Vitest Configuration** — Configures unit and component testing framework

### **Testing Infrastructure**
- **Test Setup** — Initializes testing libraries and DOM matchers
- **Store Tests** — Validates state management for chat sessions, tab content, and UI state
- **Component Tests** — Verifies concurrent rendering, sidebar, right panel, and progress effects
- **Utility Tests** — Tests message sanitization logic

### **Core Application**
- **Application Shell** — Main entry point with exception handling and filter coordination
- **Bootstrap** — Initializes React, authentication context, and project context

### **State Management (Zustand Stores)**
- **Chat & Conversation** — Manages chat session runtime state and conversation titles
- **Canvas & Strategy** — Handles canvas runtime state and strategy flow visualization
- **Tab Management** — Coordinates tab content and UI state across interface
- **Entity Synchronization** — Manages entity sync and favorites persistence
- **Notifications** — Tracks notification state with attachment details and read status
- **Dashboard & Preview** — Manages playground dashboard and support video preview states
- **Draft Streaming** — Handles draft content streaming operations

### **Journey Flow Management**
- **Flow Definitions** — Type definitions for journey flows (v1, v2, v3 versions)
- **Flow Operations** — CRUD operations, API transformation, and step-based construction
- **Flow Visualization** — Converts journey flows to React Flow graph format

### **Utility Functions**
- **Message Processing** — Formatting, sanitization, and assistant message copying
- **Data Handling** — Download, date formatting, markdown normalization, stream decoding
- **User & Validation** — User role management and validation error handling
- **Session & Storage** — Session storage and local folder tree management
- **Deletion Workflow** — Coordinates deletion operations across stores
- **Asset Management** — Help assets response handling
- **Debouncing** — Performance optimization utilities

### **Theme System**
- **Theme Configuration** — Core theme definitions and type system
- **Theme Merging** — Dynamic theme composition and customization

### **Type Definitions**
- **Notifications Types** — Notification service interfaces and attachment structures
- **Vite Environment** — Build environment type declarations

---

## Collective Achievement

These modules collectively deliver a **full-stack web application framework** that:

1. **Builds & Deploys** — Vite-based build pipeline with Tailwind CSS and PostCSS optimization
2. **Tests Comprehensively** — Unit, component, and integration testing across stores, utilities, and UI
3. **Manages State Efficiently** — Zustand-based stores for chat, canvas, tabs, notifications, and entity synchronization
4. **Visualizes Workflows** — Journey flow system supporting multiple format versions and React Flow rendering
5. **Processes Content** — Message formatting, sanitization, streaming, and markdown normalization
6. **Persists & Synchronizes** — Session storage, favorites, entity sync, and deletion workflows
7. **Customizes Appearance** — Dynamic theming with merge capabilities
8. **Handles User Context** — Authentication, role-based access, and project context management

---

## Major Functional Areas

| Area | Purpose |
|------|---------|
| **Build Tooling** | Vite, PostCSS, Tailwind, Vitest configuration |
| **State Management** | 15+ Zustand stores for chat, canvas, tabs, notifications, sync |
| **Journey Workflows** | Multi-version flow definitions, CRUD, visualization |
| **Message Operations** | Formatting, sanitization, assistant copying, streaming |
| **Testing** | Setup, store validation, component verification, utility tests |
| **Theming** | Configuration, merging, type system |
| **Data Utilities** | Downloads, dates, validation, storage, deletion workflows |

### Architecture Layers
- **Presentation Layer**: UI composition, pages/components, routing/navigation entry points
  - Example files: web/src/router/routes.tsx, web/src/pages/AuthLogoutPage.tsx, web/src/pages/CanvasPage.tsx, web/src/pages/CollectionsPage.tsx
- **Application Layer**: Use-case orchestration and service-level coordination
  - Example files: web/src/auth/services/KeycloakAPI.ts, notification/service/tests/__init__.py, notification/service/tests/conftest.py, notification/service/tests/test_api_notifications.py
- **Domain Layer**: Domain models/entities and core business data structures
  - Example files: notification/library/tests/test_models.py, notification/library/reinvention_notifications/models.py, notification/library/reinvention_notifications/serializers.py, backend/src/app/models/__init__.py
- **Infrastructure Layer**: Guards/interceptors/API clients/environment-facing integration
  - Example files: web/src/utils/journeyFlowFromApi.ts, web/src/data/mockDraftsApiResponse.ts, web/src/api/canvas-client.ts, web/src/api/help-assets-api.ts
- **Shared Layer**: Reusable utilities/shared components/common modules
  - Example files: web/src/utils/customMessageUtils.ts, web/src/hooks/sessionHelpers.ts, web/src/contexts/rightPanelUtils.ts, web/src/auth/authUtils.ts

### Module Catalog
**web/src/api/session-api.ts**

This module acts as api-client with an estimated architectural importance score of 96. It is associated with the infrastructure layer where responsibilities include guards/interceptors/api clients/environment-facing integration. Its function aligns with web session operations. Dependency analysis marks this as a hotspot because api mapping/integration control point and it influences features: core. Evidence: Role: api-client; Imported by 46 module(s); Cross-feature or core scope; Contains HTTP integration.

**web/src/utils/journeyFlowTypes.ts**

This module acts as other with an estimated architectural importance score of 63. Its function aligns with web journey operations. Dependency analysis marks this as a hotspot because cross-feature reusable module and it influences features: core. Evidence: Role: other; Imported by 31 module(s); Cross-feature or core scope.

**web/src/router/routes.tsx**

This module acts as route with an estimated architectural importance score of 60. It is associated with the presentation layer where responsibilities include ui composition, pages/components, routing/navigation entry points. Its function aligns with web router operations. Dependency analysis marks this as a hotspot because routing/navigation control point and it influences features: core. Evidence: Role: route; Imported by 22 module(s); Cross-feature or core scope.

**web/src/theme/types.ts**

This module acts as other with an estimated architectural importance score of 55. Its function aligns with web theme operations. Dependency analysis marks this as a hotspot because cross-feature reusable module and it influences features: core. Evidence: Role: other; Imported by 27 module(s); Cross-feature or core scope.

**web/src/components/AppTooltip.tsx**

This module acts as other with an estimated architectural importance score of 47. Dependency analysis marks this as a hotspot because cross-feature reusable module and it influences features: core. Evidence: Role: other; Imported by 23 module(s); Cross-feature or core scope.

**web/src/auth/authUtils.ts**

This module acts as utility with an estimated architectural importance score of 42. It is associated with the shared layer where responsibilities include reusable utilities/shared components/common modules. Its function aligns with authentication. Dependency analysis marks this as a hotspot because auth/security control point and it influences features: core. Evidence: Role: utility; Imported by 16 module(s); Cross-feature or core scope.

**web/src/auth/hooks/useAuth.ts**

This module acts as other with an estimated architectural importance score of 39. Its function aligns with authentication. Dependency analysis marks this as a hotspot because auth/security control point and it influences features: core. Evidence: Role: other; Imported by 15 module(s); Cross-feature or core scope.

**web/src/utils/assets.ts**

This module acts as other with an estimated architectural importance score of 33. Its function aligns with web assets operations. Dependency analysis marks this as a hotspot because cross-feature reusable module and it influences features: core. Evidence: Role: other; Imported by 16 module(s); Cross-feature or core scope; Contains router/navigation logic.

**web/src/types/notifications.ts**

This module acts as other with an estimated architectural importance score of 27. Its function aligns with web types operations. Dependency analysis marks this as a hotspot because cross-feature reusable module and it influences features: core. Evidence: Role: other; Imported by 9 module(s); Cross-feature or core scope.

**web/tests/stores/useTabContentStore.test.ts**

This module acts as other with an estimated architectural importance score of 25. Its function aligns with web tests operations. Dependency analysis marks this as a hotspot because cross-feature reusable module and it influences features: core. Evidence: Role: other; Imported by 12 module(s); Cross-feature or core scope.

**web/src/stores/notificationStore.ts**

This module acts as other with an estimated architectural importance score of 23. Its function aligns with web stores operations. Evidence: Role: other; Imported by 7 module(s); Cross-feature or core scope.

**web/src/stores/useEntitySyncStore.ts**

This module acts as other with an estimated architectural importance score of 23. Its function aligns with web stores operations. Dependency analysis marks this as a hotspot because cross-feature reusable module and it influences features: core. Evidence: Role: other; Imported by 11 module(s); Cross-feature or core scope.

**web/src/auth/services/KeycloakAPI.ts**

This module acts as service with an estimated architectural importance score of 22. It is associated with the application layer where responsibilities include use-case orchestration and service-level coordination. Its function aligns with authentication. Evidence: Role: service; Imported by 2 module(s); Cross-feature or core scope; Contains HTTP integration.

**web/src/stores/canvasSessionStore.ts**

This module acts as other with an estimated architectural importance score of 19. Its function aligns with web stores operations. Dependency analysis marks this as a hotspot because cross-feature reusable module and it influences features: core. Evidence: Role: other; Imported by 9 module(s); Cross-feature or core scope.

**web/src/stores/stepProgressStore.ts**

This module acts as other with an estimated architectural importance score of 19. Its function aligns with web stores operations. Evidence: Role: other; Imported by 9 module(s); Cross-feature or core scope.

### Dependency Hotspots
| Module | Why Critical | Dependent Features |
| --- | --- | --- |
| web/src/api/session-api.ts | API mapping/integration control point | core |
| web/src/utils/journeyFlowTypes.ts | Cross-feature reusable module | core |
| web/src/theme/types.ts | Cross-feature reusable module | core |
| web/src/components/AppTooltip.tsx | Cross-feature reusable module | core |
| web/src/router/routes.tsx | Routing/navigation control point | core |
| web/src/auth/authUtils.ts | Auth/security control point | core |
| web/src/utils/assets.ts | Cross-feature reusable module | core |
| web/src/auth/hooks/useAuth.ts | Auth/security control point | core |
| web/tests/stores/useTabContentStore.test.ts | Cross-feature reusable module | core |
| web/src/stores/useEntitySyncStore.ts | Cross-feature reusable module | core |
| web/src/types/notifications.ts | Cross-feature reusable module | core |
| web/src/stores/canvasSessionStore.ts | Cross-feature reusable module | core |

### API Endpoints
| Method | Path | Source |
| --- | --- | --- |
| POST | /api/chat/sessions | web/src/hooks/useSession.ts |
| GET | /api/canvas?page=${page}&page_size=${pageSize} | web/src/api/canvas-client.ts |
| POST | /api/canvas | web/src/api/canvas-client.ts |
| GET | /api/canvas/${id} | web/src/api/canvas-client.ts |
| PUT | /api/canvas/${id} | web/src/api/canvas-client.ts |
| DELETE | /api/canvas/${id} | web/src/api/canvas-client.ts |
| POST | /api/canvas/${id}/duplicate | web/src/api/canvas-client.ts |
| POST | /api/nodes/${canvasId} | web/src/api/canvas-client.ts |
| PUT | /api/nodes/${canvasId}/${nodeId} | web/src/api/canvas-client.ts |
| DELETE | /api/nodes/${canvasId}/${nodeId} | web/src/api/canvas-client.ts |
| POST | /api/connections/${canvasId} | web/src/api/canvas-client.ts |
| DELETE | /api/connections/${canvasId}/${connectionId} | web/src/api/canvas-client.ts |
| GET | /health | notification/service/tests/test_api_notifications.py |
| GET | /api/v1/notifications | notification/service/tests/test_api_notifications.py |
| POST | /api/v1/notifications/mark-all-read | notification/service/tests/test_api_notifications.py |
| GET | /api/v1/notifications/unread-count | notification/service/tests/test_api_notifications.py |
| GET | /health | notification/service/app/main.py |
| GET | /unread-count | notification/service/app/api/v1/notifications.py |
| POST | /mark-all-read | notification/service/app/api/v1/notifications.py |
| PATCH | /{notification_id}/read | notification/service/app/api/v1/notifications.py |
| PATCH | /{notification_id}/unread | notification/service/app/api/v1/notifications.py |
| GET | /v1/worklist/tasks?task_types=NotARealType | backend/tests/test_worklist_api.py |
| POST | /v1/worklist/tasks | backend/tests/test_worklist_api.py |
| GET | /v1/worklist/assignee | backend/tests/test_worklist_api.py |
| GET | /v1/worklist/assignee?phase=phase-1&step_id=step-1 | backend/tests/test_worklist_api.py |
| GET | /health | backend/src/app/main.py |
| POST | /upload | backend/src/app/api/v1/artifacts.py |
| GET | /presigned-url | backend/src/app/api/v1/artifacts.py |
| GET | /events | backend/src/app/api/v1/audit.py |
| GET | /events/{project_id} | backend/src/app/api/v1/audit.py |
| GET | /archived | backend/src/app/api/v1/chat.py |
| GET | /archived/{chat_id} | backend/src/app/api/v1/chat.py |
| GET | /archived/{chat_id}/history | backend/src/app/api/v1/chat.py |
| POST | /{chat_id}/stream | backend/src/app/api/v1/chat.py |
| GET | /{chat_id}/history | backend/src/app/api/v1/chat.py |
| POST | /{chat_id}/custom | backend/src/app/api/v1/chat.py |
| PUT | /rename/{chat_id} | backend/src/app/api/v1/chat.py |
| GET | /{chat_session_id}/summary | backend/src/app/api/v1/chat_summary.py |
| POST | /request | backend/src/app/api/v1/early_access.py |
| GET | /requests | backend/src/app/api/v1/early_access.py |
| POST | /favorites | backend/src/app/api/v1/favorites.py |
| GET | /favorites | backend/src/app/api/v1/favorites.py |
| GET | /tree | backend/src/app/api/v1/files.py |
| GET | /content | backend/src/app/api/v1/files.py |
| GET | /db | backend/src/app/api/v1/health.py |
| GET | /ready | backend/src/app/api/v1/health.py |
| GET | /assets | backend/src/app/api/v1/help_support.py |
| GET | /assets/preview-url | backend/src/app/api/v1/help_support.py |
| GET | /assets/metadata | backend/src/app/api/v1/help_support.py |
| GET | /assets/thumbnail | backend/src/app/api/v1/help_support.py |
| GET | /assets/stream | backend/src/app/api/v1/help_support.py |
| GET | /ih-models | backend/src/app/api/v1/ih_models.py |
| GET | /agents/{agent_id} | backend/src/app/api/v1/integration_hub.py |
| GET | /template | backend/src/app/api/v1/journey.py |
| GET | /{journey_id}/draft | backend/src/app/api/v1/journey.py |
| PUT | /{journey_id}/draft | backend/src/app/api/v1/journey.py |
| POST | /{journey_id}/versions | backend/src/app/api/v1/journey.py |
| GET | /{journey_id}/versions | backend/src/app/api/v1/journey.py |
| GET | /{journey_id}/versions/{version_id} | backend/src/app/api/v1/journey.py |
| POST | /save/template | backend/src/app/api/v1/journey.py |
| POST | /draft | backend/src/app/api/v1/journey.py |
| DELETE | /template/{template_id} | backend/src/app/api/v1/journey.py |
| GET | /get-tools-list | backend/src/app/api/v1/marketplace.py |
| GET | /get-marketplace-agents | backend/src/app/api/v1/marketplace.py |
| POST | /create | backend/src/app/api/v1/project.py |
| PUT | /edit/{project_id} | backend/src/app/api/v1/project.py |
| GET | /all | backend/src/app/api/v1/project.py |
| GET | /archived | backend/src/app/api/v1/project.py |
| GET | /archived/{project_id} | backend/src/app/api/v1/project.py |
| POST | /{project_id}/restore | backend/src/app/api/v1/project.py |
| GET | /clients | backend/src/app/api/v1/project.py |
| GET | /industries | backend/src/app/api/v1/project.py |
| GET | /type | backend/src/app/api/v1/project.py |
| GET | /team-members | backend/src/app/api/v1/project.py |
| GET | /models | backend/src/app/api/v1/project.py |
| GET | /agent_selection_policies | backend/src/app/api/v1/project.py |
| GET | /roles | backend/src/app/api/v1/project.py |
| GET | /keycloak_users | backend/src/app/api/v1/project.py |
| GET | /{project_id}/audit-events | backend/src/app/api/v1/project.py |
| POST | /context | backend/src/app/api/v1/project_context.py |
| GET | /context/all | backend/src/app/api/v1/project_context.py |
| GET | /{project_id}/context | backend/src/app/api/v1/project_context.py |
| GET | /{project_id}/context/{context_id} | backend/src/app/api/v1/project_context.py |
| PUT | /context/edit/{context_id} | backend/src/app/api/v1/project_context.py |
| GET | /{step_id}/audit-events | backend/src/app/api/v1/steps.py |
| POST | /generate-ppt | backend/src/app/api/v1/tools.py |
| POST | /invoke | backend/src/app/api/v1/tools.py |
| GET | /visualization/{step_id} | backend/src/app/api/v1/visualization.py |
| GET | /tasks | backend/src/app/api/v1/worklist.py |
| POST | /tasks | backend/src/app/api/v1/worklist.py |
| GET | /assignee | backend/src/app/api/v1/worklist.py |
| GET | /filters | backend/src/app/api/v1/worklist.py |
| PATCH | /tasks/{task_id} | backend/src/app/api/v1/worklist.py |

### State Transitions
| State | Transition | Source |
| --- | --- | --- |
| idle | Status assigned in web/src/hooks/sessionTypes.ts | web/src/hooks/sessionTypes.ts |
| pkce_state | STATE assigned in web/src/auth/authUtils.ts | web/src/auth/authUtils.ts |
| loading | Status assigned in web/src/auth/types.ts | web/src/auth/types.ts |
| unauthenticated | status assigned in web/src/auth/context/AuthProvider.tsx | web/src/auth/context/AuthProvider.tsx |
| authenticated | status assigned in web/src/auth/context/AuthProvider.tsx | web/src/auth/context/AuthProvider.tsx |
| error | status assigned in web/src/auth/context/AuthProvider.tsx | web/src/auth/context/AuthProvider.tsx |
| paused | status assigned in web/src/data/mockDraftsApiResponse.ts | web/src/data/mockDraftsApiResponse.ts |
| draft | Status assigned in web/src/components/journey-flow/JourneyFlowDiagramReactFlowView.tsx | web/src/components/journey-flow/JourneyFlowDiagramReactFlowView.tsx |
| ACTIVE | status assigned in web/src/utils/journeyFlowTypesV2.ts | web/src/utils/journeyFlowTypesV2.ts |
| pending | Status assigned in web/src/mocks/notificationFixtures.ts | web/src/mocks/notificationFixtures.ts |
| ready | status assigned in web/tests/components/AppShell.concurrent.test.tsx | web/tests/components/AppShell.concurrent.test.tsx |
| read | Status assigned in web/src/types/notifications.ts | web/src/types/notifications.ts |
| unread | status assigned in web/src/stores/notificationStore.ts | web/src/stores/notificationStore.ts |
| pending | Status assigned in web/src/mocks/notificationFixtures.ts | web/src/mocks/notificationFixtures.ts |
| completed | Status assigned in web/src/mocks/notificationFixtures.ts | web/src/mocks/notificationFixtures.ts |
| Success | Status assigned in web/src/components/StepExecutionHistory.tsx | web/src/components/StepExecutionHistory.tsx |
| loading | Status assigned in web/src/auth/types.ts | web/src/auth/types.ts |
| error | status assigned in web/src/auth/context/AuthProvider.tsx | web/src/auth/context/AuthProvider.tsx |
| completed | Status assigned in web/src/mocks/notificationFixtures.ts | web/src/mocks/notificationFixtures.ts |
| execution_completed | status assigned in backend/src/app/helpers/streaming_event_handlers.py | backend/src/app/helpers/streaming_event_handlers.py |

### Components
| File |
| --- |
| web/library/components/Button.tsx |
| web/library/components/ChatTextArea.tsx |
| web/library/components/Dropdown.test.tsx |
| web/library/components/Dropdown.tsx |
| web/library/components/EllipseLoader/EllipseLoader.tsx |
| web/library/components/IconButton.tsx |
| web/library/components/Input.tsx |
| web/library/components/TextArea.tsx |
| web/library/components/Toast.tsx |
| web/library/components/Typography.tsx |
| web/src/auth/components/AuthCallback.tsx |
| web/src/auth/components/AuthSkeletonScreen.tsx |
| web/src/auth/components/ProtectedRoute.tsx |
| web/src/chat/components/SafeHtml.tsx |
| web/src/components/AgentMarketplaceGrid.tsx |
| web/src/components/AgentMarketplacePanel.tsx |
| web/src/components/AppShell.tsx |
| web/src/components/AppTooltip.tsx |
| web/src/components/AskModeToolbar.tsx |
| web/src/components/BackgroundGradient.tsx |
| web/src/components/BrainModelMenu.tsx |
| web/src/components/Canvas.tsx |
| web/src/components/CanvasView.tsx |
| web/src/components/ChatFloatingBubble.tsx |
| web/src/components/ChatPanel.tsx |
| web/src/components/ClampedText.tsx |
| web/src/components/DuplicateProjectNameDialog.tsx |
| web/src/components/ErrorState.tsx |
| web/src/components/FloatingVideoPreview.tsx |
| web/src/components/FullScreenMarkdownPreview.tsx |
| web/src/components/Header.tsx |
| web/src/components/HomePlusMenu.tsx |
| web/src/components/IconShowcase.tsx |
| web/src/components/Layout.tsx |
| web/src/components/Loader.tsx |
| web/src/components/LoadingSpinner.tsx |
| web/src/components/MonacoExplorer.tsx |
| web/src/components/NotificationCenter/NotificationCenter.tsx |
| web/src/components/NotificationCenter/NotificationDetail.tsx |
| web/src/components/NotificationCenter/NotificationFilters.tsx |
| web/src/components/NotificationCenter/NotificationItem.tsx |
| web/src/components/NotificationCenter/NotificationSortDropdown.tsx |
| web/src/components/NotificationCenter/index.ts |
| web/src/components/NotificationCenter/notificationIcons.tsx |
| web/src/components/PdfPreview.tsx |
| web/src/components/PptxPreview.tsx |
| web/src/components/Preview.tsx |
| web/src/components/PreviewMarkdown.tsx |
| web/src/components/ProjectDeleteConfirmationDialog.tsx |
| web/src/components/PromptCard.tsx |
| web/src/components/RightPanel.tsx |
| web/src/components/Sidebar.tsx |
| web/src/components/StepAgent.tsx |
| web/src/components/StepConfigPanel.tsx |
| web/src/components/StepExecutionHistory.tsx |
| web/src/components/StepOverview.tsx |
| web/src/components/StepProgressEffects.tsx |
| web/src/components/StepTabs.tsx |
| web/src/components/StepsList.tsx |
| web/src/components/StrategyFlowChannelEffects.tsx |
| web/src/components/TeamMembersManager.tsx |
| web/src/components/TransparentSection.tsx |
| web/src/components/UserMenu.tsx |
| web/src/components/Worklist.tsx |
| web/src/components/WorklistView.tsx |
| web/src/components/chat/MarkdownRenderer.tsx |
| web/src/components/chat/StepsRenderer.tsx |
| web/src/components/chat/ThinkingThread.tsx |
| web/src/components/dashboard/MarketplaceDashboard.tsx |
| web/src/components/dashboard/dashboardOverview.ts |
| web/src/components/journey-flow/AddNewPhasePopover.tsx |
| web/src/components/journey-flow/AddNewStepPopover.tsx |
| web/src/components/journey-flow/AddStepNode.tsx |
| web/src/components/journey-flow/DiagramPhaseNode.tsx |
| web/src/components/journey-flow/DiagramStepNode.tsx |
| web/src/components/journey-flow/FinishNode.tsx |
| web/src/components/journey-flow/HierarchicalJourneyFlowMode.tsx |
| web/src/components/journey-flow/HierarchicalJourneyFlowView.tsx |
| web/src/components/journey-flow/JourneyFlowDiagramReactFlowView.tsx |
| web/src/components/journey-flow/JourneyFlowEmptyState.tsx |
| web/src/components/journey-flow/JourneyFlowTextEmptyState.tsx |
| web/src/components/journey-flow/JourneyFlowView.tsx |
| web/src/components/journey-flow/PhaseNode.tsx |
| web/src/components/journey-flow/PhaseToPhaseEdge.tsx |
| web/src/components/journey-flow/PhaseToStepEdge.tsx |
| web/src/components/journey-flow/SingleLineEdge.tsx |
| web/src/components/journey-flow/StartNode.tsx |
| web/src/components/journey-flow/StepNode.tsx |
| web/src/components/journey-flow/StepNodeDropdownMenu.tsx |
| web/src/components/journey-flow/StepToStepEdge.tsx |
| web/src/components/journey-flow/index.ts |
| web/src/components/journey-flow/useDragToPan.ts |
| web/src/components/project-configuration/ProjectActivityLog.test.tsx |
| web/src/components/project-configuration/ProjectActivityLog.tsx |
| web/src/components/project-configuration/ProjectActivityLogDateRangeDialog.tsx |
| web/src/components/project-configuration/ProjectActivityLogHeader.tsx |
| web/src/components/project-configuration/ProjectConfigurationTabs.tsx |
| web/src/components/project-configuration/ProjectContext.tsx |
| web/src/components/project-configuration/ProjectDetailsDataView.tsx |
| web/src/components/project-configuration/ProjectGeneral.tsx |
| web/src/components/project-configuration/ProjectProperties.tsx |
| web/src/components/project-configuration/ProjectTeamMembers.tsx |
| web/src/components/step-configuration/assign-members/AssignMembers.tsx |
| web/src/components/step-configuration/assign-members/shared.ts |
| web/src/components/step-configuration/assign-members/useAssignMembersData.ts |
| web/src/components/step-configuration/assign-members/useAssignMembersUI.ts |
| web/src/components/step-configuration/step-activity-log/StepActivityLog.tsx |
| web/src/components/step-configuration/step-activity-log/stepActivityLogShared.ts |
| web/src/components/step-configuration/step-activity-log/useStepActivityLogFilters.ts |
| web/src/components/step-configuration/step-activity-log/useStepActivityLogSetup.ts |
| web/src/components/successToastExample.tsx |
| web/src/mcp/components/Checkbox.tsx |
| web/src/mcp/components/McpButton.tsx |
| web/src/mcp/components/McpFieldFallback.tsx |
| web/src/mcp/components/McpForm.tsx |
| web/src/mcp/components/McpInput.tsx |
| web/src/mcp/components/McpMultiSelect.tsx |
| web/src/mcp/components/McpRenderer.tsx |
| web/tests/components/AppShell.concurrent.test.tsx |
| web/tests/components/RightPanel.test.tsx |
| web/tests/components/Sidebar.test.tsx |
| web/tests/components/StepProgressEffects.test.tsx |

### Services
| File |
| --- |
| backend/src/app/services/__init__.py |
| backend/src/app/services/artifact_service.py |
| backend/src/app/services/audit_service.py |
| backend/src/app/services/chat_service.py |
| backend/src/app/services/chat_summary_service.py |
| backend/src/app/services/earlyaccess_service.py |
| backend/src/app/services/favorites_service.py |
| backend/src/app/services/files_service.py |
| backend/src/app/services/help_support_service.py |
| backend/src/app/services/ih_service.py |
| backend/src/app/services/journey_service.py |
| backend/src/app/services/keycloak_admin_service.py |
| backend/src/app/services/marketplace_service.py |
| backend/src/app/services/project_context_service.py |
| backend/src/app/services/project_service.py |
| backend/src/app/services/project_service_new.py |
| backend/src/app/services/reasoning_service.py |
| backend/src/app/services/tools_service.py |
| backend/src/app/services/user_service.py |
| backend/src/app/services/visualization_service.py |
| backend/src/app/services/worklist_service.py |
| notification/service/app/services/__init__.py |
| notification/service/app/services/kafka_consumer_worker.py |
| notification/service/app/services/notification_service.py |
| web/src/auth/services/KeycloakAPI.ts |

### SQL / Data Usage
| File | Snippet |
| --- | --- |
| web/tailwind.config.js | import sharedTailwindConfig from './library/tailwind.config.js'; |
| web/tailwind.config.js | * Uses the shared design system preset from @reinvention-ai/canvas-core. |
| web/vite.config.ts | import { resolve } from 'path'; |
| web/vite.config.ts | import { fileURLToPath } from 'url'; |
| web/vite.config.ts | import react from '@vitejs/plugin-react'; |
| web/vite.config.ts | import autoprefixer from 'autoprefixer'; |
| web/vite.config.ts | import tailwindcss from 'tailwindcss'; |
| web/vite.config.ts | import { defineConfig } from 'vitest/config'; |
| web/vite.config.ts | // Resolve CSS imports from canvas-core |
| web/vitest.config.ts | import { defineConfig } from 'vitest/config'; |
| web/tests/setup.ts | import * as matchers from '@testing-library/jest-dom/matchers'; |
| web/tests/setup.ts | import { cleanup } from '@testing-library/react'; |
| web/tests/setup.ts | import { afterEach, expect } from 'vitest'; |
| web/tests/stores/useChatSessionRuntimeStore.test.ts | import { beforeEach, describe, expect, it } from 'vitest'; |
| web/tests/stores/useChatSessionRuntimeStore.test.ts | import { useChatSessionRuntimeStore } from '../../src/stores/useChatSessionRuntimeStore'; |
| web/tests/stores/useTabContentStore.test.ts | import { beforeEach, describe, expect, it } from 'vitest'; |
| web/tests/stores/useTabContentStore.test.ts | import type { VisualizationApiResponse } from '../../src/api/session-api'; |
| web/tests/stores/useTabContentStore.test.ts | import { useTabContentStore } from '../../src/stores/useTabContentStore'; |
| web/tests/stores/useTabUiStore.test.ts | import { beforeEach, describe, expect, it } from 'vitest'; |
| web/tests/stores/useTabUiStore.test.ts | import { useTabUiStore } from '../../src/stores/useTabUiStore'; |
| web/tests/components/AppShell.concurrent.test.tsx | import { fireEvent, render, screen, waitFor } from '@testing-library/react'; |
| web/tests/components/AppShell.concurrent.test.tsx | import React from 'react'; |
| web/tests/components/AppShell.concurrent.test.tsx | import { MemoryRouter } from 'react-router-dom'; |
| web/tests/components/AppShell.concurrent.test.tsx | import { beforeEach, describe, expect, it, vi } from 'vitest'; |
| web/tests/components/AppShell.concurrent.test.tsx | import AppShell from '../../src/components/AppShell'; |
| web/tests/components/AppShell.concurrent.test.tsx | import { useStrategyFlowStore } from '../../src/stores/strategyFlowStore'; |
| web/tests/components/AppShell.concurrent.test.tsx | import { useCanvasRuntimeStore } from '../../src/stores/useCanvasRuntimeStore'; |
| web/tests/components/AppShell.concurrent.test.tsx | import { useChatSessionRuntimeStore } from '../../src/stores/useChatSessionRuntimeStore'; |
| web/tests/components/AppShell.concurrent.test.tsx | import { useTabContentStore } from '../../src/stores/useTabContentStore'; |
| web/tests/components/AppShell.concurrent.test.tsx | import { useTabUiStore } from '../../src/stores/useTabUiStore'; |
| web/tests/components/AppShell.concurrent.test.tsx | {(chatProps.messages ?? []).map((m) => m.content).join('\|')} |
| web/tests/components/AppShell.concurrent.test.tsx | 'chat-1': buildWorkerState('chat-1', 'message-from-chat-1'), |
| web/tests/components/AppShell.concurrent.test.tsx | 'chat-2': buildWorkerState('chat-2', 'message-from-chat-2'), |
| web/tests/components/AppShell.concurrent.test.tsx | expect(cached[0]?.content).toContain('message-from-chat-1'); |
| web/tests/components/AppShell.concurrent.test.tsx | content: 'late-stream-update-chat-1', |
| web/tests/components/AppShell.concurrent.test.tsx | const contents = cached.map((m) => m.content).join('\|'); |
| web/tests/components/AppShell.concurrent.test.tsx | expect(contents).toContain('late-stream-update-chat-1'); |
| web/tests/components/RightPanel.test.tsx | import { fireEvent, render, screen } from '@testing-library/react'; |
| web/tests/components/RightPanel.test.tsx | import { MemoryRouter, useLocation } from 'react-router-dom'; |
| web/tests/components/RightPanel.test.tsx | import { describe, expect, it } from 'vitest'; |
| web/tests/components/RightPanel.test.tsx | } from '../../src/contexts/RightPanelContext'; |
| web/tests/components/RightPanel.test.tsx | it('does not update URL when opening step config (no panel query params written)', () => { |
| web/tests/components/Sidebar.test.tsx | import { fireEvent, render, screen } from '@testing-library/react'; |
| web/tests/components/Sidebar.test.tsx | import { beforeEach, describe, expect, it, vi } from 'vitest'; |
| web/tests/components/Sidebar.test.tsx | import Sidebar from '../../src/components/Sidebar'; |
| web/tests/components/Sidebar.test.tsx | it('should remove active state from previous item', () => { |
| web/tests/components/Sidebar.test.tsx | it('should update aria-label when state changes', () => { |
| web/tests/components/StepProgressEffects.test.tsx | import { render } from '@testing-library/react'; |
| web/tests/components/StepProgressEffects.test.tsx | import { beforeEach, describe, expect, it } from 'vitest'; |
| web/tests/components/StepProgressEffects.test.tsx | import { StepProgressEffects } from '../../src/components/StepProgressEffects'; |
| web/tests/components/StepProgressEffects.test.tsx | import { useStepProgressStore } from '../../src/stores/stepProgressStore'; |
| web/tests/components/StepProgressEffects.test.tsx | import { useCanvasRuntimeStore } from '../../src/stores/useCanvasRuntimeStore'; |
| web/tests/components/StepProgressEffects.test.tsx | it('ignores llm-system-event updates from non-active chat', () => { |
| web/tests/chat/sanitize.test.ts | * from chat message content to prevent Cross-Site Scripting (XSS) attacks. |
| web/tests/chat/sanitize.test.ts | import { describe, expect, it } from 'vitest'; |
| web/tests/chat/sanitize.test.ts | import { sanitizeHtml, sanitizeMarkdownContent } from '../../src/chat/utils/sanitize'; |
| web/tests/chat/sanitize.test.ts | it('removes javascript: URLs from href attributes', () => { |
| web/tests/chat/sanitize.test.ts | it('removes <script> tags from markdown with embedded HTML', () => { |
| web/src/App.tsx | import React from 'react'; |
| web/src/App.tsx | import { useTokenRefresh } from './auth/hooks/useTokenRefresh'; |
| web/src/App.tsx | import FloatingVideoPreview from './components/FloatingVideoPreview'; |
| web/src/App.tsx | import AppRouter from './router'; |
| web/src/main.tsx | import React from 'react'; |
| web/src/main.tsx | import ReactDOM from 'react-dom/client'; |
| web/src/main.tsx | import App from './App'; |
| web/src/main.tsx | import { AuthProvider } from './auth/context/AuthProvider'; |
| web/src/main.tsx | import { ProjectsProvider } from './contexts/ProjectsContext'; |
| web/src/main.tsx | import { ThemeProvider } from './theme'; |
| web/src/utils/assets.ts | *   import { getAssetUrl } from '@/utils/assets'; |
| web/src/utils/assets.ts | *   import { img } from '@/utils/assets'; |
| web/src/utils/assets.ts | // Remove leading slash from route path |
| web/src/utils/assistantMessageCopy.ts | import type { ChatMessage, StepItem } from '../hooks/useSession'; |
| web/src/utils/assistantMessageCopy.ts | import { extractMetadataFromText } from '../llm-form-engine/formMetadataParser'; |
| web/src/utils/assistantMessageCopy.ts | return lines.join('\n'); |
| web/src/utils/assistantMessageCopy.ts | .join('\n\n'); |
| web/src/utils/assistantMessageCopy.ts | return chunks.join('\n\n').trim(); |
| web/src/utils/customMessageUtils.ts | * Use this when you don't have access to usePostCustomMessage() (e.g. from a non-React callback). |
| web/src/utils/deletionWorkflow.ts | import { useFavoritesStore } from '../stores/useFavoritesStore'; |
| web/src/utils/deletionWorkflow.ts | import { useEntitySyncStore } from '../stores/useEntitySyncStore'; |
| web/src/utils/deletionWorkflow.ts | import { useTabContentStore } from '../stores/useTabContentStore'; |
| web/src/utils/deletionWorkflow.ts | import { useConversationTitleByChatStore } from '../stores/conversationTitleByChatStore'; |
| web/src/utils/deletionWorkflow.ts | * Applies client-side delete side effects in one place so |
| web/src/utils/deletionWorkflow.ts | * project and chat delete can share the same workflow. |
| web/src/utils/journeyFlow.ts | * Use this module to validate journey-flow.json and perform insert, remove, reorder, move. |
| web/src/utils/journeyFlow.ts | } from './journeyFlowTypes'; |
| web/src/utils/journeyFlow.ts | } from './journeyFlowTypes'; |
| web/src/utils/journeyFlow.ts | } from './journeyFlowCrud'; |
| web/src/utils/journeyFlow.ts | export type { DuplicateStepOptions, RemoveStepOptions } from './journeyFlowCrud'; |
| web/src/utils/journeyFlowCrud.ts | * Insert at specific location, remove, reorder — each returns a validated document. |
| web/src/utils/journeyFlowCrud.ts | } from './journeyFlowTypes'; |
| web/src/utils/journeyFlowCrud.ts | import { validateStrategyFlow } from './journeyFlowTypes'; |
| web/src/utils/journeyFlowCrud.ts | * Insert a step at a specific location (phaseId + parentStepId + index). |
| web/src/utils/journeyFlowCrud.ts | if (!result.valid) throw new Error(result.errors.map((e) => e.message).join('; ')); |
| web/src/utils/journeyFlowCrud.ts | * Insert a phase at a specific index (after the phase at that index). |
| web/src/utils/journeyFlowCrud.ts | * index 0 = insert after first phase; index = phases.length - 1 = insert after last phase. |
| web/src/utils/journeyFlowCrud.ts | // Phase-to-phase edges are built by strategyFlowToDiagramFlow from phases order; doc.edges holds step edges only |
| web/src/utils/journeyFlowCrud.ts | if (!result.valid) throw new Error(result.errors.map((e) => e.message).join('; ')); |
| web/src/utils/journeyFlowCrud.ts | if (!result.valid) throw new Error(result.errors.map((e) => e.message).join('; ')); |
| web/src/utils/journeyFlowCrud.ts | if (!result.valid) throw new Error(result.errors.map((e) => e.message).join('; ')); |
| web/src/utils/journeyFlowCrud.ts | // Apply longer "from" ids first so step-5-a-01 -> step-5 is used before step-5-a -> step-4 (prefix) |
| web/src/utils/journeyFlowCrud.ts | if (!result.valid) throw new Error(result.errors.map((e) => e.message).join('; ')); |
| web/src/utils/journeyFlowCrud.ts | if (!result.valid) throw new Error(result.errors.map((e) => e.message).join('; ')); |
| web/src/utils/journeyFlowCrud.ts | * For full move with id renumbering (e.g. 11.A.01 -> 12.A), use the move logic from strategyFlowMoveStep if present; here we do a simpler move that keeps the step id and updates pa |
| web/src/utils/journeyFlowCrud.ts | if (!result.valid) throw new Error(result.errors.map((e) => e.message).join('; ')); |
| web/src/utils/journeyFlowCrud.ts | * Add a new top-level step at the end of the linear flow and connect it with an edge from the previous last step. |
| web/src/utils/journeyFlowCrud.ts | // Empty canvas: insert first step in first phase |
| web/src/utils/journeyFlowCrud.ts | * Copy a step and insert it as a new top-level step (right after the source if top-level, or right after the step's top-level ancestor if it's a sub-step). |
| web/src/utils/journeyFlowCrud.ts | for (const [from, to] of replacements) { |
| web/src/utils/journeyFlowFromApi.ts | } from './journeyFlowTypes'; |
| web/src/utils/journeyFlowFromApi.ts | import { getStepDisplayDescription, getStepDisplayTitle } from './journeyFlowTypes'; |
| web/src/utils/journeyFlowFromApi.ts | /** Phase display name on step (from backend streaming_helpers). Used when deriving phases from steps. */ |
| web/src/utils/journeyFlowFromApi.ts | /** Phase details on step (phaseName from backend). */ |
| web/src/utils/journeyFlowFromApi.ts | /** Phase display name from /drafts API (camelCase). Shown in journey-flow-phase-node__title. */ |
| web/src/utils/journeyFlowFromApi.ts | /** Phase display name from /drafts API (snake_case). */ |
| web/src/utils/journeyFlowFromApi.ts | /** Phase title from /drafts API (camelCase). */ |
| web/src/utils/journeyFlowFromApi.ts | /** Phase title from /drafts API (snake_case). */ |
| web/src/utils/journeyFlowFromApi.ts | /** Type guard: response is the list-from-API shape (not the full StrategyFlowDocument) */ |
| web/src/utils/journeyFlowFromApi.ts | * Build StrategyFlowDocument from API list response. |
| web/src/utils/journeyFlowFromApi.ts | * Converts step_id → id, derives edges from mapStepId, and fills UI fields (Step No., Step Name, etc.). |
| web/src/utils/journeyFlowFromApi.ts | * Build phases from API when present; otherwise derive from unique step phaseIds |

### Entity Candidates
- APIKeyMiddleware
- AgentModel
- ApiError
- AppException
- ArtifactService
- AskModeIconMarkdownTest
- Attachment
- AttachmentMetadata
- AttachmentSchema
- AuditEvent
- AuditEventListResponse
- AuditEventResponse
- AuditServiceClassificationTest
- Base
- BatchContextCreateRequest
- BatchContextCreateResponse
- BatchContextInput
- Bedrock
- Block
- CanvasClient
- CanvasEngine
- CanvasEventBus
- CanvasPanel
- CanvasProvider
- CanvasStateManager
- ChatRequest
- ChatSession
- ChatSessionGetResponse
- ChatSessionRequest
- ChatSessionResponse
- ChatSessionTitleUpdateRequest
- ChatSessionUpdateRequest
- ChatStreamEvent
- ChatStreamRequest
- ChatSummaryTriggerRule
- CommandRegistry
- Config
- ConsumerError
- ContextAttachmentInput
- ContextAttachmentResponse
- ContextDocumentInfo
- ConversationHistory
- ConversationHistoryResponse
- ConversationMessage
- CreateFileRequest
- CreateProjectRequest
- CreateProjectResponse
- DatabaseError
- DocumentAttachment
- EarlyAccessRequest
- EarlyAccessResponse
- EarlyPreviewAccessRequest
- EditorSync
- Environment
- ErrorDetail
- ErrorResponse
- ExtensionActivator
- ExternalServiceError
- ExtractTenantUserAndInfoTest
- FakeKeyDetail
- FakeNotificationService
- Favorite
- FavoriteRequest
- FavoriteResponse
- FileContentResponse
- FilesService
- ForbiddenError
- Gemini
- GeneratePPTResponse
- GitLabClient
- HealthResponse
- HelpAssetItem
- HelpAssetMetadataResponse
- HelpAssetsResponse
- HelpPreviewUrlResponse
- HelpSupportS3Service
- HelpSupportS3ServiceTest
- HelpThumbnailResponse
- IHDebugLogger
- IntegrationHubRequest
- IntegrationHubResponse
- InvokeToolResponse
- Journey
- JourneyChatSession
- JourneyCreateRequest
- JourneyCreateResponse
- JourneyDraft
- JourneyDraftResponse
- JourneyResponse
- JourneyStatus
- JourneyTemplate
- JourneyTemplateBuyerPersonaItem
- JourneyTemplateDraftRequest
- JourneyTemplateRequest
- JourneyUpdateDraftRequest
- JourneyUpdateDraftRequiredRequest
- JourneyVersion
- JourneyVersionCreateRequest
- JourneyVersionResponse
- KafkaConsumerWorker
