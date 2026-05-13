# Diagram Generation

Generated at: 2026-05-13T09:03:05.992Z

## Diagrams

### Item 1

- **Type:** system-context

- **Description:** This diagram shows who uses the application—including guest visitors, logged-in users, and moderators—and defines the clear boundary of what the system controls versus external services it may depend on.

- **Mermaid:** flowchart LR
  BOUNDARY[Application Boundary]
  APP[Application]
  BOUNDARY -.contains.-> APP
  ACT0[Guest user] --> APP
  ACT1[Authenticated user] --> APP
  ACT2[Moderator] --> APP
  ACT3[Admin] --> APP
  ACT7[Content Creator] --> APP
  ACT8[Auditor] --> APP
  ACT9[API Consumer] --> APP
  APP --> EXT0[Authentication Service]
  APP --> EXT1[Audit Logging System]
  APP --> EXT2[Content Moderation Service]

#### Evidence

- actor:Guest user
- actor:Authenticated user
- actor:Moderator
- actor:Admin
- actor:Customer
- actor:Support Agent
- actor:Manager
- api:POST /api/chat/sessions
- llm-actor:Content Creator
- llm-actor:Auditor
- llm-actor:API Consumer
- llm-external:Authentication Service
- llm-external:Audit Logging System
- llm-external:Content Moderation Service

- **Confidence:** medium

### Item 2

- **Type:** architecture

- **Description:** The system is organized in layers, with each layer handling a specific responsibility: the top layer manages the user interface, middle layers handle business logic, and lower layers manage data and infrastructure.

- **Mermaid:** flowchart TB
  subgraph L0["Presentation Layer"]
  L0_0["Routes Tsx"]
  L0_1["Auth Logout Page Tsx"]
  L0_2["Canvas Page Tsx"]
  L0_R{{"UI composition, pages/components, routing/navigati"}}
  end
  subgraph L1["Application Layer"]
  L1_0["Keycloak API Ts"]
  L1_1["Init Py"]
  L1_2["Conftest Py"]
  L1_R{{"Use-case orchestration and service-level coordinat"}}
  end
  L0 --> L1
  subgraph L2["Domain Layer"]
  L2_0["Test Models Py"]
  L2_1["Models Py"]
  L2_2["Serializers Py"]
  L2_R{{"Domain models/entities and core business data stru"}}
  end
  L1 --> L2
  subgraph L3["Infrastructure Layer"]
  L3_0["Journey Flow From Api Ts"]
  L3_1["Mock Drafts Api Response Ts"]
  L3_2["Canvas Client Ts"]
  L3_R{{"Guards/interceptors/API clients/environment-facing"}}
  end
  L2 --> L3
  subgraph L4["Shared Layer"]
  L4_0["Custom Message Utils Ts"]
  L4_1["Session Helpers Ts"]
  L4_2["Right Panel Utils Ts"]
  L4_R{{"Reusable utilities/shared components/common module"}}
  end
  L3 --> L4

#### Evidence

- layer:Presentation Layer
- file:web/src/router/routes.tsx
- file:web/src/pages/AuthLogoutPage.tsx
- file:web/src/pages/CanvasPage.tsx
- layer:Application Layer
- file:web/src/auth/services/KeycloakAPI.ts
- file:notification/service/tests/__init__.py
- file:notification/service/tests/conftest.py
- layer:Domain Layer
- file:notification/library/tests/test_models.py

- **Confidence:** high

### Item 3

- **Type:** domain-model

- **Description:** This diagram maps out the core business concepts and entities in the system—such as app configuration, initialization processes, and notifications—and shows how they relate to each other.

- **Mermaid:** classDiagram
  class Attachment
  class Notification
  class Project
  class User
  class Agent_Model
  class Alembic_Version
  class Alembic_Version_Notification
  class App_Exception
  class App_Ui_Schema
  class Ask_Mode_Icon_Markdown_Test
  Notification --> Key Detail Schema
  Notification --> Attachment Schema
  Notification --> Base
  Notification --> Notification Key Detail
  Models --> Priority
  Models --> Source Product
  Models --> Key Detail
  Models --> Attachment
  Audit --> Project Audit Entry
  Audit --> Project Audit Events Grouped
  class Canvas
  class Node
  class Connection
  class Chat_Session
  class Audit_Event
  User "1" --> "*" Project : creates and manages
  Project "1" --> "*" Canvas : contains
  Canvas "1" --> "*" Node : contains
  Canvas "1" --> "*" Connection : defines relationships between
  Node "1" --> "*" Connection : participates in
  User "1" --> "*" Chat_Session : initiates
  Canvas "1" --> "*" Attachment : references
  Node "1" --> "*" Attachment : references
  User "1" --> "*" Notification : receives
  Project "1" --> "*" Notification : generates
  User "1" --> "*" Audit_Event : performs actions tracked by
  Canvas "1" --> "*" Audit_Event : generates
  Node "1" --> "*" Audit_Event : generates
  Agent_Model ..> Chat_Session : powers

#### Evidence

- model-file-entity:App Ui Schema
- model-file-entity:Init
- model-file-entity:Notification
- model-file-entity:Models
- entity-candidate:Agent Model
- entity-candidate:App Exception
- entity-candidate:Ask Mode Icon Markdown Test
- entity-candidate:Attachment
- signal-entity:User
- signal-entity:Question
- signal-entity:Answer
- signal-entity:Tag
- relation:Notification --> Key Detail Schema
- relation:Notification --> Attachment Schema
- relation:Notification --> Base
- relation:Notification --> Notification Key Detail
- relation:attachment->notification via symbol:important_symbol
- relation:attachment->project via symbol:important_symbol
- relation:notification->user via flow:Notifications flow
- relation:notification->auth via symbol:important_symbol
- llm-relation:User "1" --> "*" Project : creates and manages
- llm-relation:Project "1" --> "*" Canvas : contains
- llm-relation:Canvas "1" --> "*" Node : contains
- llm-relation:Canvas "1" --> "*" Connection : defines relationships between

- **Confidence:** high

### Item 4

- **Type:** dependency-graph

- **Description:** This shows how different parts of the codebase depend on each other, with thicker connections indicating areas where components are tightly linked and may need coordinated changes.

- **Mermaid:** flowchart LR
  Components[Components]
  React[React]
  Stores[Stores]
  Icons[Icons]
  React_Icons[React Icons]
  Utils[Utils]
  Pages[Pages]
  Journey_Flow[Journey Flow]
  V1[V1]
  Fastapi[Fastapi]
  Versions_Backup[Versions Backup]
  Typing[Typing]
  Router[Router]
  Alembic[Alembic]
  Services[Services]
  Logging[Logging]
  Components ==> React
  Components ==> Stores
  Components ==> Icons
  Components ==> React_Icons
  Components ==> Utils
  Pages ==> Icons
  Journey_Flow ==> Icons
  Journey_Flow ==> Utils
  Pages ==> React
  V1 ==> Fastapi
  Versions_Backup ==> Typing
  Router ==> Pages
  Journey_Flow ==> React
  Versions_Backup ==> Alembic
  Services ==> Logging

#### Evidence

- dep:web/tailwind.config.js imports ./library/tailwind.config.js
- dep:web/vite.config.ts imports path
- dep:web/vite.config.ts imports url
- dep:web/vite.config.ts imports @vitejs/plugin-react
- dep:web/vite.config.ts imports autoprefixer
- dep:web/vite.config.ts imports tailwindcss
- dep:web/vite.config.ts imports vitest/config
- dep:web/vitest.config.ts imports vitest/config

- **Confidence:** medium

### Item 5

- **Type:** api-surface

- **Description:** This is a catalog of all the endpoints available for external systems or applications to interact with, organized by resource type and showing which operations (create, read, update) each endpoint supports.

- **Mermaid:** flowchart TB
  API[API Gateway]
  API --> Canvas[Canvas]
  Canvas --> Canvas_E0["POST /api/canvas"]
  Canvas --> Canvas_E1["GET /api/canvas/${id}"]
  Canvas --> Canvas_E2["PUT /api/canvas/${id}"]
  Canvas --> Canvas_MORE["+2 more"]
  API --> Archived[Archived]
  Archived --> Archived_E0["GET /archived"]
  Archived --> Archived_E1["GET /archived/{chat_id}"]
  Archived --> Archived_E2["GET /archived/{chat_id}/history"]
  Archived --> Archived_MORE["+2 more"]
  API --> Assets[Assets]
  Assets --> Assets_E0["GET /assets"]
  Assets --> Assets_E1["GET /assets/preview-url"]
  Assets --> Assets_E2["GET /assets/metadata"]
  Assets --> Assets_MORE["+2 more"]
  API --> _journey_Id_[{journey Id}]
  _journey_Id_ --> _journey_Id__E0["GET /{journey_id}/draft"]
  _journey_Id_ --> _journey_Id__E1["PUT /{journey_id}/draft"]
  _journey_Id_ --> _journey_Id__E2["POST /{journey_id}/versions"]
  _journey_Id_ --> _journey_Id__MORE["+2 more"]
  API --> Worklist[Worklist]
  Worklist --> Worklist_E0["GET /v1/worklist/tasks?task_types=NotARealType"]
  Worklist --> Worklist_E1["POST /v1/worklist/tasks"]
  Worklist --> Worklist_E2["GET /v1/worklist/assignee"]
  Worklist --> Worklist_MORE["+1 more"]
  API --> _project_Id_[{project Id}]
  _project_Id_ --> _project_Id__E0["POST /{project_id}/restore"]
  _project_Id_ --> _project_Id__E1["GET /{project_id}/audit-events"]
  _project_Id_ --> _project_Id__E2["GET /{project_id}/context"]
  _project_Id_ --> _project_Id__MORE["+1 more"]
  API --> Nodes[Nodes]
  Nodes --> Nodes_E0["POST /api/nodes/${canvasId}"]
  Nodes --> Nodes_E1["PUT /api/nodes/${canvasId}/${nodeId}"]
  Nodes --> Nodes_E2["DELETE /api/nodes/${canvasId}/${nodeId}"]
  API --> Health[Health]
  Health --> Health_E0["GET /health"]
  Health --> Health_E1["GET /health"]
  Health --> Health_E2["GET /health"]

#### Evidence

- api:POST /api/canvas
- api:GET /api/canvas/${id}
- api:PUT /api/canvas/${id}
- api:GET /archived
- api:GET /archived/{chat_id}
- api:GET /archived/{chat_id}/history
- api:GET /assets
- api:GET /assets/preview-url
- api:GET /assets/metadata
- api:GET /{journey_id}/draft

- **Confidence:** medium

### Item 6

- **Type:** sequence

- **Description:** This diagram illustrates the step-by-step flow of a user login, showing how different parts of the system communicate and hand off work to complete the authentication process.

- **Mermaid:** sequenceDiagram
  participant Client as Client
  participant Controller as HTTP Controller
  participant StreamHandler as Streaming Event Handler
  participant JourneyHelper as Journey Helper
  participant ToolHandler as Tool Response Handler
  Client->>Controller: Submit request
  Controller->>StreamHandler: Initiate stream processing
  StreamHandler->>JourneyHelper: Retrieve customer journey context
  JourneyHelper-->>StreamHandler: Return journey context
  StreamHandler->>ToolHandler: Process tool output
  ToolHandler-->>StreamHandler: Return processed result
  StreamHandler-->>Controller: Return completed response
  Controller-->>Client: Send response
  sequenceDiagram
  participant User as User
  participant LoginPage as Login Page
  participant AuthService as Auth Service
  participant TokenStore as Token Storage
  participant Dashboard as Dashboard
  User->>LoginPage: Enter credentials and submit
  LoginPage->>AuthService: Validate user credentials
  AuthService-->>LoginPage: Auth token received
  LoginPage->>TokenStore: Store authentication token
  TokenStore-->>LoginPage: Token stored
  LoginPage->>Dashboard: Navigate to home/dashboard
  Dashboard-->>User: Display dashboard

#### Evidence

- flow:Flow from backend/src/app/helpers/streaming_event_handlers.py
- trigger:HTTP request received at controller/handler
- flow:Login flow
- trigger:User submits login form

- **Confidence:** low

## Skipped Diagrams

### Item 1

- **Type:** workflow-state

- **Reason:** Workflow states exist but do not show enough meaningful transition progression for a reliable lifecycle diagram

## Llm Enriched Domain Model

### Entities

- Canvas
- Node
- Connection
- ChatSession
- AuditEvent

### Relationships

#### Item 1

- **From:** User

- **To:** Project

- **Type:** has-many

- **Label:** creates and manages

#### Item 2

- **From:** Project

- **To:** Canvas

- **Type:** has-many

- **Label:** contains

#### Item 3

- **From:** Canvas

- **To:** Node

- **Type:** has-many

- **Label:** contains

#### Item 4

- **From:** Canvas

- **To:** Connection

- **Type:** has-many

- **Label:** defines relationships between

#### Item 5

- **From:** Node

- **To:** Connection

- **Type:** has-many

- **Label:** participates in

#### Item 6

- **From:** User

- **To:** ChatSession

- **Type:** has-many

- **Label:** initiates

#### Item 7

- **From:** Canvas

- **To:** Attachment

- **Type:** has-many

- **Label:** references

#### Item 8

- **From:** Node

- **To:** Attachment

- **Type:** has-many

- **Label:** references

#### Item 9

- **From:** User

- **To:** Notification

- **Type:** has-many

- **Label:** receives

#### Item 10

- **From:** Project

- **To:** Notification

- **Type:** has-many

- **Label:** generates

#### Item 11

- **From:** User

- **To:** AuditEvent

- **Type:** has-many

- **Label:** performs actions tracked by

#### Item 12

- **From:** Canvas

- **To:** AuditEvent

- **Type:** has-many

- **Label:** generates

#### Item 13

- **From:** Node

- **To:** AuditEvent

- **Type:** has-many

- **Label:** generates

#### Item 14

- **From:** Auth

- **To:** User

- **Type:** references

- **Label:** authenticates

#### Item 15

- **From:** Agent Model

- **To:** ChatSession

- **Type:** references

- **Label:** powers
