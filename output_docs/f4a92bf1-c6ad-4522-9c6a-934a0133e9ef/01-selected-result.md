# Selected Result

Generated at: 2026-05-13T09:03:05.973Z

## Ingestion

### Tech Stack Profile

#### Languages

- JavaScript
- Python
- SQL
- Shell
- TypeScript
- YAML

#### Frameworks

- React (high)
- Vue (medium)

#### Build Files

- package.json
- web/package.json
- web/library/package.json
- vscode-fork/package.json
- notification/Makefile
- notification/service/pyproject.toml
- notification/library/pyproject.toml
- backend/pyproject.toml

#### Config Files

- web/.env.example
- web/tsconfig.json
- web/vite.config.ts
- web/library/tsconfig.json
- vscode-fork/tsconfig.json
- notification/docker-compose.yml
- notification/service/.env.example
- notification/service/alembic.ini
- backend/.env.example
- backend/alembic.ini
- backend/docker-compose.yml

#### Deployment Descriptors

- web/Dockerfile
- web/k8s/README.md
- web/k8s/configmap.yaml
- web/k8s/deployment.yaml
- web/k8s/ingress.yaml
- web/k8s/kustomization.yaml
- web/k8s/service.yaml
- web/k8s/serviceaccount.yaml
- notification/docker-compose.yml
- notification/service/Dockerfile
- notification/k8s/configmap.yaml
- notification/k8s/ingress.yaml
- notification/k8s/kustomization.yaml
- notification/k8s/namespace.yaml
- notification/k8s/serviceaccount.yaml
- notification/k8s/kafka-topic/notification-topics.yaml
- notification/k8s/external-services/redis.yaml
- notification/k8s/app/deployment.yaml
- notification/k8s/app/service.yaml
- backend/Dockerfile
- backend/docker-compose.yml
- backend/k8s/README.md
- backend/k8s/configmap.yaml
- backend/k8s/deployment.yaml
- backend/k8s/ingress-assets.yaml
- backend/k8s/ingress.yaml
- backend/k8s/kustomization.yaml
- backend/k8s/namespace.yaml
- backend/k8s/secret.yaml
- backend/k8s/service.yaml
- backend/k8s/serviceaccount.yaml
- backend/k8s/kafka-topic/notification-topics.yaml
- backend/k8s/external-services/redis.yaml
- backend/assets/transport/SVG/helm.svg
- backend/assets/transport/PNG/64/helm.png
- backend/assets/transport/PNG/512/helm.png
- backend/assets/transport/PNG/256/helm.png
- backend/assets/transport/PNG/128/helm.png
- .github/workflows/canvas-backend.yml
- .github/workflows/canvas-web.yml
- .github/workflows/notification-service.yml

#### Test Structure

- web/.env.test
- web/vitest.config.ts
- web/tests/setup.ts
- web/tests/stores/useChatSessionRuntimeStore.test.ts
- web/tests/stores/useTabContentStore.test.ts
- web/tests/stores/useTabUiStore.test.ts
- web/tests/components/AppShell.concurrent.test.tsx
- web/tests/components/RightPanel.test.tsx
- web/tests/components/Sidebar.test.tsx
- web/tests/components/StepProgressEffects.test.tsx
- web/tests/chat/sanitize.test.ts
- web/src/mcp/__tests__/McpValidation.test.tsx
- web/src/components/project-configuration/ProjectActivityLog.test.tsx
- web/library/vitest.config.ts
- web/library/components/Dropdown.test.tsx
- vscode-fork/vitest.config.ts
- notification/service/tests/__init__.py
- notification/service/tests/conftest.py
- notification/service/tests/test_api_notifications.py
- notification/library/tests/__init__.py
- notification/library/tests/test_models.py
- docs/specs/API-Reference.md
- docs/specs/HELP_SUPPORT_S3_SOLUTION.md
- docs/specs/MarkAsFavorite-Spec.md
- docs/specs/Notification-Sample-Payloads.md
- docs/specs/Notification-Spec.md
- docs/specs/Project-Sessions-Audit-Log-Spec.md
- docs/specs/README.md
- docs/specs/USER_API_IMPLEMENTATION.md
- docs/specs/Unified-Notification-Service-Architecture.md
- docs/specs/Worklist-Spec.md
- docs/specs/journey-flow-v3-hierarchical.json
- backend/tests/.gitkeep
- backend/tests/test_ask_mode_icon_markdown.py
- backend/tests/test_audit_service.py
- backend/tests/test_help_support_service.py
- backend/tests/test_notification_helper.py
- backend/tests/test_project_audit_events.py
- backend/tests/test_security.py
- backend/tests/test_smoke.py

- **Primary Framework Type:** react

### Module Map

#### Item 1

- **Module:** .git

- **Path:** .git

- **File Count:** 26

#### Item 2

- **Module:** .github

- **Path:** .github

- **File Count:** 3

#### Item 3

- **Module:** backend

- **Path:** backend

- **File Count:** 4415

#### Item 4

- **Module:** docs

- **Path:** docs

- **File Count:** 42

#### Item 5

- **Module:** notification

- **Path:** notification

- **File Count:** 69

#### Item 6

- **Module:** output_docs

- **Path:** output_docs

- **File Count:** 9

#### Item 7

- **Module:** vscode-fork

- **Path:** vscode-fork

- **File Count:** 13

#### Item 8

- **Module:** web

- **Path:** web

- **File Count:** 543

### Entry Points

_No entries found._

### Bounded Contexts

#### Item 1

- **Name:** DB

##### Evidence

- Django app: db (models.py)

#### Item 2

- **Name:** Reinvention Notification

##### Evidence

- Django app: reinvention_notifications (models.py)
- Django app: reinvention_notifications (serializers.py)

- **Repo Path:** /tmp/a2a-repo-NBmlhI

- **Repo Name:** 

- **Role:** unknown

### Architecture Style

#### Item 1

- **Pattern:** Layered Architecture (UI/Services/Models)

- **Confidence:** high

##### Evidence

- Detected layered folders (core/services/models/layout/shared)

### Repository Type

- **Classification:** monorepo

- **Confidence:** high

#### Reasoning

- Found frontend framework: React, Vue
- Found JSX/TSX/Vue files
- Found database/migration files
- Found test files at repo root (library pattern)
- Found 2 workspace packages (monorepo indicator)
- Found lerna.json or pnpm-workspace.yaml

### Repo Signals

#### Strengths

##### Item 1

- **Signal:** Has Documentation

- **Evidence:** Found 62 documentation files

##### Item 2

- **Signal:** Has Deployment Config

- **Evidence:** Found 37 deployment configuration files

#### Weaknesses

_No entries found._

#### Gaps

##### Item 1

- **Signal:** Weak Structured Unit Test Coverage

- **Evidence:** No structured unit test coverage detected for components/services

- **Gap Classification:** Repo Maturity Gap

### Key Architectural Insights

- Real API integration clues detected (API/HTTP client files present)

### Api Integration Signals

- **Classification:** api-ready

#### Evidence

- Http client usage detected in source code
- Mock-data files/folders detected (9)

### Technical Artifacts

#### Technical Artifacts

_No entries found._

#### Scaffolding Or Placeholder Areas

_No entries found._

#### Supporting Infrastructure

- eslint.config.mjs
- tsconfig.base.json
- web/postcss.config.js
- web/tailwind.config.js
- web/tsconfig.json
- web/vite.config.ts
- web/vitest.config.ts
- web/src/styles/app-shell/step-config.scss
- web/src/config/runtime.ts
- web/src/components/StepConfigPanel.tsx
- web/src/components/step-configuration/step-activity-log/StepActivityLog.tsx
- web/src/components/step-configuration/step-activity-log/stepActivityLogShared.ts
- web/src/components/step-configuration/step-activity-log/useStepActivityLogFilters.ts
- web/src/components/step-configuration/step-activity-log/useStepActivityLogSetup.ts
- web/src/components/step-configuration/assign-members/AssignMembers.tsx
- web/src/components/step-configuration/assign-members/shared.ts
- web/src/components/step-configuration/assign-members/useAssignMembersData.ts
- web/src/components/step-configuration/assign-members/useAssignMembersUI.ts
- web/src/components/project-configuration/ProjectActivityLog.test.tsx
- web/src/components/project-configuration/ProjectActivityLog.tsx
- web/src/components/project-configuration/ProjectActivityLogDateRangeDialog.tsx
- web/src/components/project-configuration/ProjectActivityLogHeader.tsx
- web/src/components/project-configuration/ProjectConfigurationTabs.tsx
- web/src/components/project-configuration/ProjectContext.tsx
- web/src/components/project-configuration/ProjectDetailsDataView.tsx
- web/src/components/project-configuration/ProjectGeneral.tsx
- web/src/components/project-configuration/ProjectProperties.tsx
- web/src/components/project-configuration/ProjectTeamMembers.tsx
- web/src/auth/config/keycloak.config.ts
- web/public/config.js
- web/library/tailwind.config.js
- web/library/tsconfig.json
- web/library/tsup.config.ts
- web/library/vitest.config.ts
- web/library/core/canvas-engine.ts
- web/library/core/canvas-events.ts
- web/library/core/canvas-state.ts
- web/k8s/configmap.yaml
- vscode-fork/tsconfig.json
- vscode-fork/tsup.config.ts
- vscode-fork/vitest.config.ts
- notification/service/app/config.py
- notification/library/reinvention_notifications/config.py
- notification/k8s/configmap.yaml
- backend/src/app/middleware/__init__.py
- backend/src/app/middleware/auth_api_key.py
- backend/src/app/core/__init__.py
- backend/src/app/core/config.py
- backend/src/app/core/keycloak_config.py
- backend/src/app/core/lifespan.py
- backend/src/app/core/llm_client.py
- backend/src/app/core/logging.py
- backend/src/app/core/security.py
- backend/migrations/versions/b7c9d1e2f3a4_add_source_type_and_repo_config_to_journey.py
- backend/k8s/configmap.yaml

### Scaffolding Or Placeholder Areas

_No entries found._

### Inferred Domain Groups

#### Item 1

- **Domain:** Domain Modules

##### Modules

- DB

#### Item 2

- **Domain:** User & Access

##### Modules

- Reinvention Notification

- **System Overview:** A monorepo containing a full-stack web application with React and Vue frontends, Python/Node.js backend services, and notification systems. Implements layered architecture separating UI, services, and data models with deployment configurations and comprehensive documentation. Includes a forked VSCode extension module suggesting IDE integration capabilities.

- **Primary Domain:** Web application platform with notification services

## Static Analysis

### Symbol Graph

#### Item 1

- **From:** web/src/auth/services/KeycloakAPI.ts

- **To:** buildAuthorizationUrl

- **Relation:** important_symbol

#### Item 2

- **From:** web/src/auth/services/KeycloakAPI.ts

- **To:** exchangeCodeForTokens

- **Relation:** important_symbol

#### Item 3

- **From:** web/src/auth/services/KeycloakAPI.ts

- **To:** refreshAccessToken

- **Relation:** important_symbol

#### Item 4

- **From:** web/src/auth/services/KeycloakAPI.ts

- **To:** getUserInfo

- **Relation:** important_symbol

#### Item 5

- **From:** web/src/api/notifications-api.ts

- **To:** authHeaders

- **Relation:** important_symbol

#### Item 6

- **From:** notification/service/tests/test_api_notifications.py

- **To:** FakeNotificationService

- **Relation:** important_symbol

#### Item 7

- **From:** notification/service/app/config.py

- **To:** _SafeEnvSettingsSource

- **Relation:** important_symbol

#### Item 8

- **From:** notification/service/app/config.py

- **To:** Settings

- **Relation:** important_symbol

#### Item 9

- **From:** notification/service/app/services/kafka_consumer_worker.py

- **To:** KafkaConsumerWorker

- **Relation:** important_symbol

#### Item 10

- **From:** notification/service/app/services/notification_service.py

- **To:** NotificationService

- **Relation:** important_symbol

#### Item 11

- **From:** notification/service/app/schemas/notification.py

- **To:** KeyDetailSchema

- **Relation:** important_symbol

#### Item 12

- **From:** notification/service/app/schemas/notification.py

- **To:** Config

- **Relation:** important_symbol

#### Item 13

- **From:** notification/service/app/schemas/notification.py

- **To:** AttachmentSchema

- **Relation:** important_symbol

#### Item 14

- **From:** notification/service/app/models/notification.py

- **To:** Base

- **Relation:** important_symbol

#### Item 15

- **From:** notification/service/app/models/notification.py

- **To:** for

- **Relation:** important_symbol

#### Item 16

- **From:** notification/service/app/models/notification.py

- **To:** Notification

- **Relation:** important_symbol

#### Item 17

- **From:** notification/service/app/models/notification.py

- **To:** NotificationKeyDetail

- **Relation:** important_symbol

#### Item 18

- **From:** notification/service/app/db/init_db.py

- **To:** meant

- **Relation:** important_symbol

#### Item 19

- **From:** notification/service/app/api/v1/notifications.py

- **To:** from

- **Relation:** important_symbol

#### Item 20

- **From:** notification/service/app/api/v1/notifications.py

- **To:** RequestContext

- **Relation:** important_symbol

#### Item 21

- **From:** notification/library/reinvention_notifications/models.py

- **To:** Priority

- **Relation:** important_symbol

#### Item 22

- **From:** notification/library/reinvention_notifications/models.py

- **To:** SourceProduct

- **Relation:** important_symbol

#### Item 23

- **From:** notification/library/reinvention_notifications/models.py

- **To:** KeyDetail

- **Relation:** important_symbol

#### Item 24

- **From:** notification/library/reinvention_notifications/models.py

- **To:** Attachment

- **Relation:** important_symbol

#### Item 25

- **From:** backend/src/app/services/artifact_service.py

- **To:** ArtifactService

- **Relation:** important_symbol

#### Item 26

- **From:** backend/src/app/services/chat_service.py

- **To:** will

- **Relation:** important_symbol

#### Item 27

- **From:** backend/src/app/services/chat_service.py

- **To:** processes

- **Relation:** important_symbol

#### Item 28

- **From:** backend/src/app/services/chat_summary_service.py

- **To:** ChatSummaryTriggerRule

- **Relation:** important_symbol

#### Item 29

- **From:** backend/src/app/services/files_service.py

- **To:** FilesService

- **Relation:** important_symbol

#### Item 30

- **From:** backend/src/app/services/help_support_service.py

- **To:** HelpSupportS3Service

- **Relation:** important_symbol

#### Item 31

- **From:** backend/src/app/services/keycloak_admin_service.py

- **To:** KeycloakAdminError

- **Relation:** important_symbol

#### Item 32

- **From:** backend/src/app/services/tools_service.py

- **To:** ToolsService

- **Relation:** important_symbol

#### Item 33

- **From:** backend/src/app/services/user_service.py

- **To:** UserService

- **Relation:** important_symbol

#### Item 34

- **From:** backend/src/app/services/visualization_service.py

- **To:** VisualizationService

- **Relation:** important_symbol

#### Item 35

- **From:** backend/src/app/models/audit.py

- **To:** AuditEventResponse

- **Relation:** important_symbol

#### Item 36

- **From:** backend/src/app/models/audit.py

- **To:** AuditEventListResponse

- **Relation:** important_symbol

#### Item 37

- **From:** backend/src/app/models/audit.py

- **To:** ProjectAuditEntry

- **Relation:** important_symbol

#### Item 38

- **From:** backend/src/app/models/audit.py

- **To:** ProjectAuditEventsGrouped

- **Relation:** important_symbol

#### Item 39

- **From:** backend/src/app/models/auth.py

- **To:** LoginRequest

- **Relation:** important_symbol

#### Item 40

- **From:** backend/src/app/models/auth.py

- **To:** TokenValidateRequest

- **Relation:** important_symbol

#### Item 41

- **From:** backend/src/app/models/auth.py

- **To:** UserInfoResponse

- **Relation:** important_symbol

#### Item 42

- **From:** backend/src/app/models/auth.py

- **To:** ChatRequest

- **Relation:** important_symbol

#### Item 43

- **From:** backend/src/app/models/chat.py

- **To:** ChatSessionRequest

- **Relation:** important_symbol

#### Item 44

- **From:** backend/src/app/models/chat.py

- **To:** ChatSessionResponse

- **Relation:** important_symbol

#### Item 45

- **From:** backend/src/app/models/chat.py

- **To:** ChatSessionGetResponse

- **Relation:** important_symbol

#### Item 46

- **From:** backend/src/app/models/chat.py

- **To:** ChatSessionUpdateRequest

- **Relation:** important_symbol

#### Item 47

- **From:** backend/src/app/models/early_access.py

- **To:** EarlyPreviewAccessRequest

- **Relation:** important_symbol

#### Item 48

- **From:** backend/src/app/models/early_access.py

- **To:** EarlyAccessResponse

- **Relation:** important_symbol

#### Item 49

- **From:** backend/src/app/models/errors.py

- **To:** ErrorDetail

- **Relation:** important_symbol

#### Item 50

- **From:** backend/src/app/models/errors.py

- **To:** ErrorResponse

- **Relation:** important_symbol

#### Item 51

- **From:** backend/src/app/models/errors.py

- **To:** Config

- **Relation:** important_symbol

#### Item 52

- **From:** backend/src/app/models/favorite.py

- **To:** FavoriteRequest

- **Relation:** important_symbol

#### Item 53

- **From:** backend/src/app/models/favorite.py

- **To:** FavoriteResponse

- **Relation:** important_symbol

#### Item 54

- **From:** backend/src/app/models/files.py

- **To:** CreateFileRequest

- **Relation:** important_symbol

#### Item 55

- **From:** backend/src/app/models/files.py

- **To:** UploadFilesResponse

- **Relation:** important_symbol

#### Item 56

- **From:** backend/src/app/models/files.py

- **To:** TreeEntry

- **Relation:** important_symbol

#### Item 57

- **From:** backend/src/app/models/files.py

- **To:** FileContentResponse

- **Relation:** important_symbol

#### Item 58

- **From:** backend/src/app/models/health.py

- **To:** HealthResponse

- **Relation:** important_symbol

#### Item 59

- **From:** backend/src/app/models/help_support.py

- **To:** HelpAssetItem

- **Relation:** important_symbol

#### Item 60

- **From:** backend/src/app/models/help_support.py

- **To:** HelpAssetsResponse

- **Relation:** important_symbol

#### Item 61

- **From:** backend/src/app/models/help_support.py

- **To:** HelpPreviewUrlResponse

- **Relation:** important_symbol

#### Item 62

- **From:** backend/src/app/models/help_support.py

- **To:** HelpAssetMetadataResponse

- **Relation:** important_symbol

#### Item 63

- **From:** backend/src/app/models/journey.py

- **To:** JourneyStatus

- **Relation:** important_symbol

#### Item 64

- **From:** backend/src/app/models/journey.py

- **To:** JourneyResponse

- **Relation:** important_symbol

#### Item 65

- **From:** backend/src/app/models/journey.py

- **To:** JourneyCreateResponse

- **Relation:** important_symbol

#### Item 66

- **From:** backend/src/app/models/journey.py

- **To:** JourneyCreateRequest

- **Relation:** important_symbol

#### Item 67

- **From:** backend/src/app/models/project.py

- **To:** AttachmentMetadata

- **Relation:** important_symbol

#### Item 68

- **From:** backend/src/app/models/project.py

- **To:** ProjectAttachmentCreateInput

- **Relation:** important_symbol

#### Item 69

- **From:** backend/src/app/models/project.py

- **To:** ProjectAttachmentResponse

- **Relation:** important_symbol

#### Item 70

- **From:** backend/src/app/models/project.py

- **To:** ProjectChatSessionInfo

- **Relation:** important_symbol

#### Item 71

- **From:** backend/src/app/models/project_context.py

- **To:** ProjectContextCreateRequest

- **Relation:** important_symbol

#### Item 72

- **From:** backend/src/app/models/project_context.py

- **To:** ProjectContextCreateResponse

- **Relation:** important_symbol

#### Item 73

- **From:** backend/src/app/models/project_context.py

- **To:** ProjectContextResponse

- **Relation:** important_symbol

#### Item 74

- **From:** backend/src/app/models/project_context.py

- **To:** BatchContextInput

- **Relation:** important_symbol

#### Item 75

- **From:** backend/src/app/models/project_new.py

- **To:** ContextAttachmentInput

- **Relation:** important_symbol

#### Item 76

- **From:** backend/src/app/models/project_new.py

- **To:** ProjectContextInput

- **Relation:** important_symbol

#### Item 77

- **From:** backend/src/app/models/project_new.py

- **To:** ProjectTeamMemberInput

- **Relation:** important_symbol

#### Item 78

- **From:** backend/src/app/models/project_new.py

- **To:** CreateProjectRequest

- **Relation:** important_symbol

#### Item 79

- **From:** backend/src/app/models/tools.py

- **To:** GeneratePPTResponse

- **Relation:** important_symbol

#### Item 80

- **From:** backend/src/app/models/tools.py

- **To:** InvokeToolResponse

- **Relation:** important_symbol

### Dependency Graph

#### Item 1

- **File:** web/postcss.config.js

##### Imports

_No entries found._

#### Item 2

- **File:** web/tailwind.config.js

##### Imports

- ./library/tailwind.config.js

#### Item 3

- **File:** web/vite.config.ts

##### Imports

- path
- url
- @vitejs/plugin-react
- autoprefixer
- tailwindcss
- vitest/config

#### Item 4

- **File:** web/vitest.config.ts

##### Imports

- vitest/config

#### Item 5

- **File:** web/tests/setup.ts

##### Imports

- @testing-library/jest-dom/matchers
- @testing-library/react
- vitest

#### Item 6

- **File:** web/tests/stores/useChatSessionRuntimeStore.test.ts

##### Imports

- vitest
- ../../src/stores/useChatSessionRuntimeStore

#### Item 7

- **File:** web/tests/stores/useTabContentStore.test.ts

##### Imports

- vitest
- ../../src/api/session-api
- ../../src/stores/useTabContentStore

#### Item 8

- **File:** web/tests/stores/useTabUiStore.test.ts

##### Imports

- vitest
- ../../src/stores/useTabUiStore

#### Item 9

- **File:** web/tests/components/AppShell.concurrent.test.tsx

##### Imports

- @testing-library/react
- react
- react-router-dom
- vitest
- ../../src/components/AppShell
- ../../src/stores/strategyFlowStore
- ../../src/stores/useCanvasRuntimeStore
- ../../src/stores/useChatSessionRuntimeStore
- ../../src/stores/useTabContentStore
- ../../src/stores/useTabUiStore

#### Item 10

- **File:** web/tests/components/RightPanel.test.tsx

##### Imports

- @testing-library/react
- react-router-dom
- vitest
- ../../src/contexts/RightPanelContext

#### Item 11

- **File:** web/tests/components/Sidebar.test.tsx

##### Imports

- @testing-library/react
- vitest
- ../../src/components/Sidebar

#### Item 12

- **File:** web/tests/components/StepProgressEffects.test.tsx

##### Imports

- @testing-library/react
- vitest
- ../../src/components/StepProgressEffects
- ../../src/stores/stepProgressStore
- ../../src/stores/useCanvasRuntimeStore

#### Item 13

- **File:** web/tests/chat/sanitize.test.ts

##### Imports

- vitest
- ../../src/chat/utils/sanitize

#### Item 14

- **File:** web/src/App.tsx

##### Imports

- react
- ./auth/hooks/useTokenRefresh
- ./components/FloatingVideoPreview
- ./router

#### Item 15

- **File:** web/src/main.tsx

##### Imports

- react
- react-dom/client
- ./App
- ./auth/context/AuthProvider
- ./contexts/ProjectsContext
- ./theme

#### Item 16

- **File:** web/src/vite-env.d.ts

##### Imports

_No entries found._

#### Item 17

- **File:** web/src/utils/assets.ts

##### Imports

- @/utils/assets

#### Item 18

- **File:** web/src/utils/assistantMessageCopy.ts

##### Imports

- ../hooks/useSession
- ../llm-form-engine/formMetadataParser

#### Item 19

- **File:** web/src/utils/customMessageUtils.ts

##### Imports

_No entries found._

#### Item 20

- **File:** web/src/utils/debounce.ts

##### Imports

_No entries found._

#### Item 21

- **File:** web/src/utils/deletionWorkflow.ts

##### Imports

- ../stores/useFavoritesStore
- ../stores/useEntitySyncStore
- ../stores/useTabContentStore
- ../stores/conversationTitleByChatStore

#### Item 22

- **File:** web/src/utils/downloadFile.ts

##### Imports

_No entries found._

#### Item 23

- **File:** web/src/utils/formatDates.ts

##### Imports

_No entries found._

#### Item 24

- **File:** web/src/utils/journeyFlow.ts

##### Imports

_No entries found._

#### Item 25

- **File:** web/src/utils/journeyFlowCrud.ts

##### Imports

- ./journeyFlowTypes

#### Item 26

- **File:** web/src/utils/journeyFlowFromApi.ts

##### Imports

- ./journeyFlowTypes

#### Item 27

- **File:** web/src/utils/journeyFlowFromSteps.ts

##### Imports

- ./journeyFlowTypes

#### Item 28

- **File:** web/src/utils/journeyFlowToReactFlow.ts

##### Imports

- @xyflow/react
- ./journeyFlowTypes

#### Item 29

- **File:** web/src/utils/journeyFlowTypes.ts

##### Imports

_No entries found._

#### Item 30

- **File:** web/src/utils/journeyFlowTypesV2.ts

##### Imports

_No entries found._

#### Item 31

- **File:** web/src/utils/journeyFlowTypesV3.ts

##### Imports

_No entries found._

#### Item 32

- **File:** web/src/utils/localFolderTree.ts

##### Imports

_No entries found._

#### Item 33

- **File:** web/src/utils/messageFormatter.ts

##### Imports

- react

#### Item 34

- **File:** web/src/utils/normalizeMarkdown.ts

##### Imports

_No entries found._

#### Item 35

- **File:** web/src/utils/publishedCodeExplorer.ts

##### Imports

- ./localFolderTree

#### Item 36

- **File:** web/src/utils/publishedCodeMockData.ts

##### Imports

- ./publishedCodeExplorer
- react
- react-dom/client
- ./App

#### Item 37

- **File:** web/src/utils/sessionStorage.ts

##### Imports

_No entries found._

#### Item 38

- **File:** web/src/utils/streamDecoder.ts

##### Imports

_No entries found._

#### Item 39

- **File:** web/src/utils/userRoles.ts

##### Imports

_No entries found._

#### Item 40

- **File:** web/src/utils/validation.ts

##### Imports

_No entries found._

#### Item 41

- **File:** web/src/types/notifications.ts

##### Imports

_No entries found._

#### Item 42

- **File:** web/src/theme/index.ts

##### Imports

_No entries found._

#### Item 43

- **File:** web/src/theme/mergeTheme.ts

##### Imports

- ./types

#### Item 44

- **File:** web/src/theme/themes.ts

##### Imports

- ./types

#### Item 45

- **File:** web/src/theme/types.ts

##### Imports

_No entries found._

#### Item 46

- **File:** web/src/stores/canvasSessionStore.ts

##### Imports

- zustand
- zustand/middleware
- ../api/session-api

#### Item 47

- **File:** web/src/stores/conversationTitleByChatStore.ts

##### Imports

- zustand

#### Item 48

- **File:** web/src/stores/conversationTitleStore.ts

##### Imports

- zustand
- ./conversationTitleByChatStore

#### Item 49

- **File:** web/src/stores/index.ts

##### Imports

_No entries found._

#### Item 50

- **File:** web/src/stores/marketplaceAgentsStore.ts

##### Imports

- zustand

#### Item 51

- **File:** web/src/stores/notificationStore.ts

##### Imports

- zustand
- ../api/notifications-api
- ../auth/authUtils
- ../types/notifications

#### Item 52

- **File:** web/src/stores/playgroundDashboardStore.ts

##### Imports

- zustand

#### Item 53

- **File:** web/src/stores/rightPanelStore.ts

##### Imports

- zustand
- zustand/react/shallow
- ../contexts/rightPanelUtils

#### Item 54

- **File:** web/src/stores/stepProgressStore.ts

##### Imports

- zustand
- zustand/react/shallow

#### Item 55

- **File:** web/src/stores/strategyFlowStore.ts

##### Imports

- zustand
- ../utils/journeyFlowTypes

#### Item 56

- **File:** web/src/stores/supportVideoPreviewStore.ts

##### Imports

- zustand
- ../pages/helpSupportData

#### Item 57

- **File:** web/src/stores/useCanvasRuntimeStore.ts

##### Imports

- zustand
- ../utils/journeyFlowTypes

#### Item 58

- **File:** web/src/stores/useChatSessionRuntimeStore.ts

##### Imports

- zustand

#### Item 59

- **File:** web/src/stores/useDraftStreamStore.ts

##### Imports

- zustand
- ../hooks/useSSE

#### Item 60

- **File:** web/src/stores/useEntitySyncStore.ts

##### Imports

- zustand

#### Item 61

- **File:** web/src/stores/useFavoritesStore.ts

##### Imports

- zustand

#### Item 62

- **File:** web/src/stores/useTabContentStore.ts

##### Imports

- zustand
- ../api/session-api
- ../hooks/useSession
- ../utils/journeyFlowTypes

#### Item 63

- **File:** web/src/stores/useTabMetadataStore.ts

##### Imports

- zustand
- ../contexts/RightPanelContext
- ../hooks/useSession
- ../utils/journeyFlowTypes
- ./useTabContentStore
- ./useTabUiStore

#### Item 64

- **File:** web/src/stores/useTabUiStore.ts

##### Imports

- zustand
- ../contexts/RightPanelContext

#### Item 65

- **File:** web/src/router/index.tsx

##### Imports

- react
- react-router-dom
- ../components/Layout
- ./routes
- ./types

#### Item 66

- **File:** web/src/router/routes.tsx

##### Imports

- react-router-dom
- ../auth/components/AuthCallback
- ../auth/components/ProtectedRoute
- ../components/Layout
- ../components/Loader
- ../components/successToastExample
- ../pages/AuthLogoutPage
- ../pages/CanvasPage
- ../pages/CollectionsPage
- ../pages/DashboardPage
- ../pages/DropdownDemo
- ../pages/ExampleScreen
- ../pages/EarlyPreviewPage
- ../pages/FavoritesPage
- ../pages/HomePage
- ../pages/HelpSupportPage
- ../pages/IconShowcasePage
- ../pages/JourneyPage
- ../pages/LoginPage
- ../pages/MarketplacePage
- ../pages/NotFoundPage
- ../pages/ProjectDetailPage
- ../pages/ProjectsPage
- ../pages/PromptLibrary
- ../pages/TypographyDemo
- ../pages/UnauthorizedPage
- ../pages/WorklistPage

#### Item 67

- **File:** web/src/router/types.ts

##### Imports

- react

#### Item 68

- **File:** web/src/pages/AuthLogoutPage.tsx

##### Imports

- @reinvention-ai/canvas-core
- react
- react-router-dom
- ../router/routes

#### Item 69

- **File:** web/src/pages/CanvasPage.tsx

##### Imports

- react
- ../components/CanvasView
- ../hooks/use-canvas

#### Item 70

- **File:** web/src/pages/CollectionsPage.tsx

##### Imports

- react
- ../data/collections-items.json
- ../icons/file.svg
- ../icons/folderOpen.svg
- ../icons/globe.svg
- ../icons/grid.svg
- ../icons/group 2806.svg
- ../icons/list.svg
- ../icons/plus.svg
- ../icons/search.svg
- ../icons/shield.svg
- ../icons/users.svg
- ../icons/wrench.svg
- ../icons/zap.svg

#### Item 71

- **File:** web/src/pages/DashboardPage.tsx

##### Imports

- react
- ../components/dashboard/MarketplaceDashboard

#### Item 72

- **File:** web/src/pages/DropdownDemo.tsx

##### Imports

- @reinvention-ai/canvas-core
- react

#### Item 73

- **File:** web/src/pages/EarlyPreviewPage.tsx

##### Imports

- @reinvention-ai/canvas-core
- react
- ../config/runtime
- ../utils/assets
- ./earlyPreview.constants

#### Item 74

- **File:** web/src/pages/ExampleScreen.tsx

##### Imports

- @reinvention-ai/canvas-core
- react

#### Item 75

- **File:** web/src/pages/FavoritesPage.tsx

##### Imports

- @reinvention-ai/canvas-core
- react
- ../api/session-api
- ../hooks/useOpenFavoriteNavigation
- ../stores/useEntitySyncStore
- ../stores/useFavoritesStore
- ../icons/search.svg

#### Item 76

- **File:** web/src/pages/HelpSupportPage.tsx

##### Imports

- react
- react-dom
- react-icons/lu
- ./helpSupportData
- ../components/PdfPreview
- ../stores/supportVideoPreviewStore
- ../utils/downloadFile

#### Item 77

- **File:** web/src/pages/HomePage.tsx

##### Imports

- @reinvention-ai/canvas-core
- react
- react-icons/lu
- react-router-dom
- ../components/BrainModelMenu
- ../components/HomePlusMenu
- ../api/session-api
- ../contexts/ThemeProvider
- ../router/routes
- ../utils/assets
- /images/stars.svg

#### Item 78

- **File:** web/src/pages/IconShowcasePage.tsx

##### Imports

- react
- ../components/IconShowcase

#### Item 79

- **File:** web/src/pages/JourneyPage.tsx

##### Imports

- @reinvention-ai/canvas-core
- react
- react-router-dom
- ../api/session-api
- ../components/AppShell
- ../router/routes

#### Item 80

- **File:** web/src/pages/LoginPage.tsx

##### Imports

- @reinvention-ai/canvas-core
- react
- react-router-dom
- ../auth/hooks/useAuth
- ../auth/components/AuthSkeletonScreen
- ../contexts/ThemeProvider
- ../router/routes
- ../utils/assets

#### Item 81

- **File:** web/src/pages/MarketplacePage.tsx

##### Imports

- react
- ../components/AgentMarketplacePanel

#### Item 82

- **File:** web/src/pages/NotFoundPage.tsx

##### Imports

- react
- react-router-dom
- ../router/routes

#### Item 83

- **File:** web/src/pages/ProjectDetailPage.tsx

##### Imports

- @reinvention-ai/canvas-core
- react
- react-dom
- react-icons/md
- react-icons/ri
- react-router-dom
- ../api/session-api
- ../components/ProjectDeleteConfirmationDialog
- ../components/DuplicateProjectNameDialog
- ../components/AppTooltip
- ../components/project-configuration/ProjectTeamMembers
- ../components/TeamMembersManager
- ../constants/projectLimits
- ../auth/hooks/useAuth
- ../hooks/useFavoriteActions
- ../hooks/useProjectDeleteConfirmation
- ../hooks/useProjectRestore
- ../icons/bookmark-check.svg
- ../icons/bookmark.svg
- ../icons/chevron-down.svg
- ../icons/copy.svg
- ../icons/dots-vertical.svg
- ../icons/edit-icon.svg
- ../icons/folder-green.svg
- ../router/routes
- ../stores/useEntitySyncStore
- ../utils/deletionWorkflow
- ../utils/validation
- @/components/project-configuration/ProjectActivityLog
- @/stores
- ../icons/folder.svg

#### Item 84

- **File:** web/src/pages/ProjectsPage.tsx

##### Imports

- @reinvention-ai/canvas-core
- react
- react-router-dom
- ../api/session-api
- ../components/AppTooltip
- ../components/TransparentSection
- ../components/ProjectDeleteConfirmationDialog
- ../hooks/useFavoriteActions
- ../hooks/useProjectDeleteConfirmation
- ../stores/useEntitySyncStore
- ../utils/deletionWorkflow
- ../icons/bookmark-check.svg
- ../icons/bookmark.svg
- ../icons/calendar.svg
- ../icons/dots-vertical.svg
- ../icons/eye.svg
- ../icons/folder-green.svg
- ../icons/folder.svg
- ../icons/right-arrow.svg
- ../icons/search.svg
- ../icons/No_activity_log.svg
- ../router/routes

#### Item 85

- **File:** web/src/pages/PromptLibrary.tsx

##### Imports

- @reinvention-ai/canvas-core
- react
- react-icons/lu
- react-router-dom
- ../api/session-api
- ../components/PromptCard
- ../data/promptData
- ../router/routes

#### Item 86

- **File:** web/src/pages/TypographyDemo.tsx

##### Imports

- @reinvention-ai/canvas-core
- react

#### Item 87

- **File:** web/src/pages/UnauthorizedPage.tsx

##### Imports

- @reinvention-ai/canvas-core
- react

#### Item 88

- **File:** web/src/pages/WorklistPage.tsx

##### Imports

- react
- ../components/Worklist
- ../components/WorklistView

#### Item 89

- **File:** web/src/pages/earlyPreview.constants.ts

##### Imports

- @reinvention-ai/canvas-core

#### Item 90

- **File:** web/src/pages/helpSupportData.ts

##### Imports

- react
- ../api/help-assets-api

#### Item 91

- **File:** web/src/mocks/marketplaceFixtures.ts

##### Imports

_No entries found._

#### Item 92

- **File:** web/src/mocks/notificationFixtures.ts

##### Imports

- ../types/notifications

#### Item 93

- **File:** web/src/mcp/utils/fieldKey.ts

##### Imports

_No entries found._

#### Item 94

- **File:** web/src/mcp/schemas/appUiSchema.ts

##### Imports

_No entries found._

#### Item 95

- **File:** web/src/mcp/hooks/useMcpParser.ts

##### Imports

- react
- ajv
- ../schemas/appUiSchema

#### Item 96

- **File:** web/src/mcp/hooks/useMcpValidator.ts

##### Imports

- react
- ajv
- ./useMcpParser
- ../utils/fieldKey

#### Item 97

- **File:** web/src/mcp/components/Checkbox.tsx

##### Imports

- @radix-ui/react-checkbox
- react
- react-icons/fi

#### Item 98

- **File:** web/src/mcp/components/McpButton.tsx

##### Imports

- react

#### Item 99

- **File:** web/src/mcp/components/McpFieldFallback.tsx

##### Imports

- react
- ../hooks/useMcpParser

#### Item 100

- **File:** web/src/mcp/components/McpForm.tsx

##### Imports

- react
- ../hooks/useMcpParser
- ../utils/fieldKey
- ./McpButton
- ./McpFieldFallback
- ./McpInput
- ./McpMultiSelect

#### Item 101

- **File:** web/src/mcp/components/McpInput.tsx

##### Imports

- react
- ../utils/fieldKey

#### Item 102

- **File:** web/src/mcp/components/McpMultiSelect.tsx

##### Imports

- react
- ../utils/fieldKey
- ./Checkbox

#### Item 103

- **File:** web/src/mcp/components/McpRenderer.tsx

##### Imports

- react
- ../../api/session-api
- ../../auth/authUtils
- ../../components/chat/MarkdownRenderer
- ../../contexts/CustomMessageContext
- ../../events/chatEvents
- ../hooks/useMcpParser
- ../hooks/useMcpValidator
- ./McpForm

#### Item 104

- **File:** web/src/mcp/__tests__/McpValidation.test.tsx

##### Imports

- react
- @testing-library/react
- @testing-library/user-event
- vitest
- ../hooks/useMcpParser

#### Item 105

- **File:** web/src/llm-form-engine/CTAMetadataRenderer.tsx

##### Imports

- react
- ./types

#### Item 106

- **File:** web/src/llm-form-engine/DynamicFormRenderer.tsx

##### Imports

- react
- ../api/session-api
- ../auth/authUtils
- ../contexts/CustomMessageContext
- ../events/chatEvents
- ./formValidation
- ./LLMFormContext
- ./types
- ./useMetadataFormStore

#### Item 107

- **File:** web/src/llm-form-engine/FormMessagePlugin.tsx

##### Imports

- react
- ../hooks/useSession
- ../stores
- ../utils/journeyFlowTypes
- ./DynamicFormRenderer
- ./GlobalMetadataSubmit
- ./LLMFormContext
- ./types

#### Item 108

- **File:** web/src/llm-form-engine/GlobalMetadataSubmit.tsx

##### Imports

- react
- ./formValidation
- ./types
- ./useMetadataFormStore

#### Item 109

- **File:** web/src/llm-form-engine/LLMFormContext.tsx

##### Imports

- react
- ./types

#### Item 110

- **File:** web/src/llm-form-engine/formMetadataParser.ts

##### Imports

- ./types

#### Item 111

- **File:** web/src/llm-form-engine/formValidation.ts

##### Imports

- ./types

#### Item 112

- **File:** web/src/llm-form-engine/index.ts

##### Imports

_No entries found._

#### Item 113

- **File:** web/src/llm-form-engine/streamMetadataDetector.ts

##### Imports

- ./formMetadataParser
- ./types

#### Item 114

- **File:** web/src/llm-form-engine/types.ts

##### Imports

_No entries found._

#### Item 115

- **File:** web/src/llm-form-engine/useMetadataFormStore.ts

##### Imports

- react

#### Item 116

- **File:** web/src/hooks/duration.ts

##### Imports

_No entries found._

#### Item 117

- **File:** web/src/hooks/sessionHelpers.ts

##### Imports

- ../api/session-api
- ../llm-form-engine/formMetadataParser
- ../mcp/hooks/useMcpParser
- ./duration
- ./sessionTypes

#### Item 118

- **File:** web/src/hooks/sessionInitResume.ts

##### Imports

- react
- ../api/session-api
- ../stores/canvasSessionStore
- ../stores/stepProgressStore
- ../stores/useTabContentStore
- ./sessionHelpers
- ./sessionRouteParams
- ./sessionTypes

#### Item 119

- **File:** web/src/hooks/sessionRouteParams.ts

##### Imports

- react-router-dom
- ../router/routes

#### Item 120

- **File:** web/src/hooks/sessionStreaming.ts

##### Imports

- react
- ../llm-form-engine/streamMetadataDetector
- ../stores/useTabContentStore
- ../utils/streamDecoder
- ./sessionHelpers
- ./sessionTypes
- ./useSSE

#### Item 121

- **File:** web/src/hooks/sessionTypes.ts

##### Imports

- ../llm-form-engine/types
- ./useSSE

#### Item 122

- **File:** web/src/hooks/sessionUpload.ts

##### Imports

- react
- ../api/session-api
- ../auth/authUtils
- ../llm-form-engine/streamMetadataDetector
- ./sessionTypes
- ./useSSE

#### Item 123

- **File:** web/src/hooks/use-canvas.ts

##### Imports

- @reinvention-ai/canvas-core
- react

#### Item 124

- **File:** web/src/hooks/use-navigation.ts

##### Imports

- react-router-dom
- ../router/routes

#### Item 125

- **File:** web/src/hooks/use-websocket.ts

##### Imports

- react

#### Item 126

- **File:** web/src/hooks/useChatTabs.ts

##### Imports

- react
- ./useSession

#### Item 127

- **File:** web/src/hooks/useFavoriteActions.ts

##### Imports

- react
- ../api/session-api
- ../stores/useFavoritesStore

#### Item 128

- **File:** web/src/hooks/useHierarchicalJourneyFlow.ts

##### Imports

- react
- ../utils/journeyFlowTypes
- ../utils/journeyFlowTypesV3
- ../api/session-api

#### Item 129

- **File:** web/src/hooks/useNotificationRealtime.ts

##### Imports

- react
- ../auth/authUtils
- ../config/runtime
- ../stores/notificationStore
- ../types/notifications

#### Item 130

- **File:** web/src/hooks/useOpenFavoriteNavigation.ts

##### Imports

- react
- react-router-dom
- ../api/session-api
- @/router/routes

#### Item 131

- **File:** web/src/hooks/useProjectDeleteConfirmation.ts

##### Imports

- react

#### Item 132

- **File:** web/src/hooks/useProjectRestore.ts

##### Imports

- react
- ../api/session-api
- ../stores/useEntitySyncStore

#### Item 133

- **File:** web/src/hooks/useSSE.ts

##### Imports

- react
- ../auth/authUtils
- ../config/runtime

#### Item 134

- **File:** web/src/hooks/useSession.ts

##### Imports

- react
- react-router-dom
- ../api/session-api
- ../llm-form-engine/streamMetadataDetector
- ../llm-form-engine/types
- ../stores/canvasSessionStore
- ../stores/conversationTitleStore
- ../stores/rightPanelStore
- ../stores/stepProgressStore
- ../stores/strategyFlowStore
- ../stores/useChatSessionRuntimeStore
- ../stores/useTabContentStore
- ../utils/debounce
- ../utils/sessionStorage
- ../utils/streamDecoder
- ./duration
- ./sessionHelpers
- ./sessionInitResume
- ./sessionStreaming
- ./sessionUpload
- ./useSSE

#### Item 135

- **File:** web/src/hooks/useSessionRouteParams.ts

##### Imports

- react-router-dom
- ../router/routes

#### Item 136

- **File:** web/src/hooks/useSystemEvent.ts

##### Imports

- react

#### Item 137

- **File:** web/src/events/chatEvents.ts

##### Imports

_No entries found._

#### Item 138

- **File:** web/src/data/mockDraftsApiResponse.ts

##### Imports

_No entries found._

#### Item 139

- **File:** web/src/data/mockJourneyDraftWithPhases.ts

##### Imports

- ../utils/journeyFlowTypes

#### Item 140

- **File:** web/src/data/mockJourneyDraftWithSubsteps.ts

##### Imports

- ../utils/journeyFlowTypes

#### Item 141

- **File:** web/src/data/mockProjects.ts

##### Imports

_No entries found._

#### Item 142

- **File:** web/src/data/promptData.ts

##### Imports

_No entries found._

#### Item 143

- **File:** web/src/contexts/ConversationTitleContext.tsx

##### Imports

- react
- ../stores/conversationTitleStore

#### Item 144

- **File:** web/src/contexts/CustomMessageContext.tsx

##### Imports

- react

#### Item 145

- **File:** web/src/contexts/JourneyFlowChannelContext.tsx

##### Imports

- react
- ../components/StrategyFlowChannelEffects
- ../stores/strategyFlowStore

#### Item 146

- **File:** web/src/contexts/JourneyFlowStoreContext.tsx

##### Imports

_No entries found._

#### Item 147

- **File:** web/src/contexts/ProjectsContext.tsx

##### Imports

- react
- ../api/session-api
- ../auth/hooks/useAuth

#### Item 148

- **File:** web/src/contexts/RightPanelContext.tsx

##### Imports

- react
- ../utils/journeyFlowTypes

#### Item 149

- **File:** web/src/contexts/StepProgressContext.tsx

##### Imports

- react
- ../components/StepProgressEffects
- ../stores/stepProgressStore

#### Item 150

- **File:** web/src/contexts/ThemeProvider.tsx

##### Imports

- react
- ../theme/mergeTheme
- ../theme/themes
- ../theme/types

#### Item 151

- **File:** web/src/contexts/rightPanelUtils.ts

##### Imports

- ../utils/journeyFlowTypes

#### Item 152

- **File:** web/src/constants/journeyEvents.ts

##### Imports

_No entries found._

#### Item 153

- **File:** web/src/constants/projectLimits.ts

##### Imports

_No entries found._

#### Item 154

- **File:** web/src/config/runtime.ts

##### Imports

_No entries found._

#### Item 155

- **File:** web/src/components/AgentMarketplaceGrid.tsx

##### Imports

- @reinvention-ai/canvas-core
- react
- react-dom
- react-icons/bs
- react-icons/hi
- react-icons/io5
- react-icons/md
- ../api/session-api
- ../icons/grid-01.svg
- ../mocks/marketplaceFixtures
- ../stores/marketplaceAgentsStore
- ../utils/journeyFlowTypes

#### Item 156

- **File:** web/src/components/AgentMarketplacePanel.tsx

##### Imports

- @reinvention-ai/canvas-core
- react
- react-icons/io5
- react-icons/lu
- ../api/session-api
- ./AppTooltip
- ../mocks/marketplaceFixtures
- ../stores/marketplaceAgentsStore

#### Item 157

- **File:** web/src/components/AppShell.tsx

##### Imports

- react
- react-router-dom
- ../api/session-api
- ../auth/hooks/useAuth
- ../constants/journeyEvents
- ../contexts/CustomMessageContext
- ../hooks/useSession
- ../router/routes
- ../stores/canvasSessionStore
- ../stores/conversationTitleByChatStore
- ../stores/useEntitySyncStore
- ../stores/notificationStore
- ../stores/strategyFlowStore
- ../stores/useCanvasRuntimeStore
- ../stores/stepProgressStore
- ../stores/useChatSessionRuntimeStore
- ../stores/useDraftStreamStore
- ../stores/useTabContentStore
- ../stores/useTabUiStore
- ../utils/customMessageUtils
- ../utils/journeyFlowFromSteps
- ../utils/journeyFlowTypes
- ./BackgroundGradient
- ./Canvas
- ./ChatFloatingBubble
- ./Header
- ./NotificationCenter
- ./RightPanel
- ./Sidebar
- ./StepProgressEffects
- ./StrategyFlowChannelEffects
- ./UserMenu

#### Item 158

- **File:** web/src/components/AppTooltip.tsx

##### Imports

- react
- react-dom

#### Item 159

- **File:** web/src/components/AskModeToolbar.tsx

##### Imports

- react-icons/bs
- ../icons/copy.svg
- ../icons/folderOpen.svg
- ../icons/three-dots-menu.svg
- ../icons/time.svg
- ./AppTooltip

#### Item 160

- **File:** web/src/components/BackgroundGradient.tsx

##### Imports

- ../contexts/ThemeProvider
- ../utils/assets

#### Item 161

- **File:** web/src/components/BrainModelMenu.tsx

##### Imports

- react
- react-dom
- ../api/session-api
- @/stores

#### Item 162

- **File:** web/src/components/Canvas.tsx

##### Imports

- @reinvention-ai/canvas-core
- react
- react-icons/md
- react-router-dom
- ../api/session-api
- ../contexts/RightPanelContext
- ../pages/CollectionsPage
- ../pages/FavoritesPage
- ../pages/ProjectsPage
- ../stores
- ../stores/useTabMetadataStore
- ../stores/useTabUiStore
- ../utils/journeyFlowTypes
- ../utils/journeyFlowTypesV3
- ./chat/MarkdownRenderer
- ./AskModeToolbar
- ./AgentMarketplacePanel
- ./AppTooltip
- ./dashboard/MarketplaceDashboard
- ./ErrorState
- ./FullScreenMarkdownPreview
- ./journey-flow/HierarchicalJourneyFlowView
- ./MonacoExplorer
- ../hooks/useHierarchicalJourneyFlow
- ./Preview
- ./PreviewMarkdown
- ./project-configuration/ProjectConfigurationTabs
- ./project-configuration/ProjectDetailsDataView
- ./StepsList
- ./WorklistView

#### Item 163

- **File:** web/src/components/CanvasView.tsx

##### Imports

- react
- ../hooks/use-canvas

#### Item 164

- **File:** web/src/components/ChatFloatingBubble.tsx

##### Imports

- @/icons/ai-starters-icon.svg

#### Item 165

- **File:** web/src/components/ChatPanel.tsx

##### Imports

- @reinvention-ai/canvas-core
- react
- react-icons/bs
- react-icons/lu
- ../api/session-api
- ../stores/useEntitySyncStore
- ../auth/authUtils
- ../events/chatEvents
- ../hooks/useSession
- ../icons/arrow-close.svg
- ../icons/thumbs-down-filled.svg
- ../icons/thumbs-down.svg
- ../icons/thumbs-up-filled.svg
- ../icons/thumbs-up.svg
- ../icons/copy.svg
- ../icons/download.svg
- ../icons/file.svg
- ../icons/loader.svg
- ../icons/plus.svg
- ../icons/send.svg
- ../icons/chat.svg
- ../icons/time.svg
- ../llm-form-engine
- ../llm-form-engine/DynamicFormRenderer
- ../llm-form-engine/FormMessagePlugin
- ../llm-form-engine/GlobalMetadataSubmit
- ../llm-form-engine/streamMetadataDetector
- ../llm-form-engine/useMetadataFormStore
- ../mcp/components/McpRenderer
- ../stores
- ../utils/assistantMessageCopy
- ../utils/validation
- ../utils/journeyFlowTypes
- ./BrainModelMenu
- ./AppTooltip
- ./chat/MarkdownRenderer
- ./chat/StepsRenderer
- ./chat/ThinkingThread

#### Item 166

- **File:** web/src/components/ClampedText.tsx

##### Imports

- react
- react-dom

#### Item 167

- **File:** web/src/components/DuplicateProjectNameDialog.tsx

##### Imports

- react
- react-dom

#### Item 168

- **File:** web/src/components/ErrorState.tsx

##### Imports

- react

#### Item 169

- **File:** web/src/components/FloatingVideoPreview.tsx

##### Imports

- react
- react-dom
- react-icons/lu
- ../api/help-assets-api
- ../stores/supportVideoPreviewStore
- ../utils/downloadFile

#### Item 170

- **File:** web/src/components/FullScreenMarkdownPreview.tsx

##### Imports

- react
- react-markdown
- rehype-sanitize
- rehype-slug
- remark-gfm
- ../api/session-api
- ../stores
- ./AppTooltip
- ../utils/journeyFlowTypes

#### Item 171

- **File:** web/src/components/Header.tsx

##### Imports

- react
- react-router-dom
- ../contexts/ThemeProvider
- ../router/routes
- ../stores/canvasSessionStore
- ../stores/notificationStore
- ../stores/stepProgressStore
- ../stores/useTabContentStore
- ../utils/assets

#### Item 172

- **File:** web/src/components/HomePlusMenu.tsx

##### Imports

- react
- react-icons/lu
- ../contexts/ProjectsContext

#### Item 173

- **File:** web/src/components/IconShowcase.tsx

##### Imports

- @reinvention-ai/canvas-core
- react
- react-icons/md

#### Item 174

- **File:** web/src/components/Layout.tsx

##### Imports

- react
- react-router-dom
- ../auth/hooks/useAuth
- ../router/routes
- ../stores/notificationStore
- ./BackgroundGradient
- ./Header
- ./NotificationCenter
- ./Sidebar
- ./UserMenu

#### Item 175

- **File:** web/src/components/Loader.tsx

##### Imports

- @reinvention-ai/canvas-core
- react
- react-icons/bs

#### Item 176

- **File:** web/src/components/LoadingSpinner.tsx

##### Imports

- react

#### Item 177

- **File:** web/src/components/MonacoExplorer.tsx

##### Imports

- react
- @monaco-editor/react
- react-icons/md
- ../hooks/use-canvas
- ../utils/localFolderTree
- ../utils/publishedCodeExplorer
- ../api/session-api
- ./AppTooltip
- @/theme

#### Item 178

- **File:** web/src/components/PdfPreview.tsx

##### Imports

- react
- pdfjs-dist
- react-icons/lu

#### Item 179

- **File:** web/src/components/PptxPreview.tsx

##### Imports

- react
- jszip
- pptx-preview

#### Item 180

- **File:** web/src/components/Preview.tsx

##### Imports

- @reinvention-ai/canvas-core
- react
- react-icons/fa
- react-icons/md
- ../api/session-api
- ../stores
- ../utils/journeyFlowTypes

#### Item 181

- **File:** web/src/components/PreviewMarkdown.tsx

##### Imports

- react
- react-markdown
- rehype-sanitize
- rehype-slug
- remark-gfm
- ../api/session-api
- ../stores

#### Item 182

- **File:** web/src/components/ProjectDeleteConfirmationDialog.tsx

##### Imports

- react
- react-dom

#### Item 183

- **File:** web/src/components/PromptCard.tsx

##### Imports

- @reinvention-ai/canvas-core
- react
- /images/stars.svg
- /images/journey.svg

#### Item 184

- **File:** web/src/components/RightPanel.tsx

##### Imports

- react
- ../hooks/useSession
- ../stores
- ./ChatPanel
- ./StepConfigPanel

#### Item 185

- **File:** web/src/components/Sidebar.tsx

##### Imports

- @reinvention-ai/canvas-core
- react
- react-dom
- react-router-dom
- react-icons/md
- react-icons/io5
- ../api/session-api
- ../auth/hooks/useAuth
- ../contexts/ProjectsContext
- ../hooks/useProjectDeleteConfirmation
- ../hooks/useProjectRestore
- ../icons/chat.svg
- ../icons/folder-check.svg
- ../icons/folder-plus.svg
- ../icons/message-circle-01.svg
- ../icons/message-plus.svg
- ../icons/projectsIcon.svg
- ../icons/bookmarkIcon.svg
- ../router/routes
- ./ProjectDeleteConfirmationDialog
- ../stores/useTabContentStore
- ../stores/conversationTitleByChatStore
- ../stores/useEntitySyncStore
- ../stores/useFavoritesStore
- ../utils/assets
- ../utils/deletionWorkflow
- ../utils/userRoles
- ./ClampedText

#### Item 186

- **File:** web/src/components/StepAgent.tsx

##### Imports

- @reinvention-ai/canvas-core
- react
- react-icons/hi
- react-icons/io5
- ../api/session-api
- ./AppTooltip
- ../icons/cpu-chip-02.svg
- ../icons/link-broken.svg
- ../icons/link.svg
- ../utils/journeyFlowTypes

#### Item 187

- **File:** web/src/components/StepConfigPanel.tsx

##### Imports

- react
- ../stores
- ../utils/journeyFlowTypes
- ../icons/correct.svg
- ../icons/git-merge.svg
- ../icons/x.svg
- ./StepAgent
- ./StepExecutionHistory
- ./StepOverview
- ./StepTabs
- ./step-configuration/assign-members/AssignMembers

#### Item 188

- **File:** web/src/components/StepExecutionHistory.tsx

##### Imports

- react

#### Item 189

- **File:** web/src/components/StepOverview.tsx

##### Imports

- @reinvention-ai/canvas-core
- react
- react-icons/md
- react-icons/ri
- ./AppTooltip

#### Item 190

- **File:** web/src/components/StepProgressEffects.tsx

##### Imports

- react
- ../stores/stepProgressStore
- ../stores/useCanvasRuntimeStore
- ../stores/useTabContentStore
- ../utils/journeyFlowTypes

#### Item 191

- **File:** web/src/components/StepTabs.tsx

##### Imports

- react
- ../icons/arrow-narrow-right.svg

#### Item 192

- **File:** web/src/components/StepsList.tsx

##### Imports

- react
- ../api/session-api
- ../contexts/CustomMessageContext
- ../contexts/ProjectsContext
- ../icons/correct.svg
- ../icons/git-merge.svg
- ../icons/x.svg
- ../stores
- ../utils/journeyFlowTypes
- ./AgentMarketplaceGrid
- ./StepAgent
- ./StepOverview
- ./StepTabs
- ./step-configuration/assign-members/AssignMembers
- ./step-configuration/step-activity-log/StepActivityLog

#### Item 193

- **File:** web/src/components/StrategyFlowChannelEffects.tsx

##### Imports

- react
- ../data/journey-flow.json
- ../data/mockDraftsApiResponse
- ../data/mockJourneyDraftWithSubsteps
- ../stores/strategyFlowStore
- ../utils/journeyFlowTypes

#### Item 194

- **File:** web/src/components/TeamMembersManager.tsx

##### Imports

- @reinvention-ai/canvas-core
- react
- react-icons/fi
- react-icons/io5
- ../auth/hooks/useAuth
- ../auth/authUtils
- ../config/runtime
- ../utils/journeyFlowTypes

#### Item 195

- **File:** web/src/components/TransparentSection.tsx

##### Imports

- react

#### Item 196

- **File:** web/src/components/UserMenu.tsx

##### Imports

- @reinvention-ai/canvas-core
- react
- react-dom
- react-icons/ai
- ../auth/hooks/useAuth
- ../utils/assets
- ../utils/userRoles
- ./ClampedText

#### Item 197

- **File:** web/src/components/Worklist.tsx

##### Imports

- react
- react-icons/lu
- ../auth/hooks/useAuth

#### Item 198

- **File:** web/src/components/WorklistView.tsx

##### Imports

- @reinvention-ai/canvas-core
- react
- react-icons/lu
- react-router-dom
- ../api/session-api
- ../icons/No_activity_log.svg
- ../contexts/ThemeProvider
- ../stores/useEntitySyncStore

#### Item 199

- **File:** web/src/components/successToastExample.tsx

##### Imports

- @reinvention-ai/canvas-core
- react

#### Item 200

- **File:** web/src/components/step-configuration/step-activity-log/StepActivityLog.tsx

##### Imports

- react
- react-icons/lu
- ../../../icons/No_activity_log.svg
- ../../../utils/formatDates
- ../../project-configuration/ProjectActivityLogDateRangeDialog
- ./useStepActivityLogFilters
- ./useStepActivityLogSetup
- ./stepActivityLogShared
- @/components/project-configuration/ProjectActivityLogHeader

#### Item 201

- **File:** web/src/components/step-configuration/step-activity-log/stepActivityLogShared.ts

##### Imports

- @/components/project-configuration/ProjectActivityLogHeader

#### Item 202

- **File:** web/src/components/step-configuration/step-activity-log/useStepActivityLogFilters.ts

##### Imports

- react
- ../../../utils/formatDates
- ../../project-configuration/ProjectActivityLogDateRangeDialog
- ../../project-configuration/ProjectActivityLogHeader
- ./stepActivityLogShared

#### Item 203

- **File:** web/src/components/step-configuration/step-activity-log/useStepActivityLogSetup.ts

##### Imports

- react
- ../../../api/session-api
- ../../../stores
- ../../project-configuration/ProjectActivityLogDateRangeDialog
- ../../project-configuration/ProjectActivityLogHeader
- ./stepActivityLogShared

#### Item 204

- **File:** web/src/components/step-configuration/assign-members/AssignMembers.tsx

##### Imports

- @reinvention-ai/canvas-core
- react
- react-icons/fi
- ./shared
- ./useAssignMembersData
- ./useAssignMembersUI

#### Item 205

- **File:** web/src/components/step-configuration/assign-members/shared.ts

##### Imports

- @reinvention-ai/canvas-core

#### Item 206

- **File:** web/src/components/step-configuration/assign-members/useAssignMembersData.ts

##### Imports

- react
- ../../../auth/hooks/useAuth
- ../../../api/session-api
- @/stores
- ./shared

#### Item 207

- **File:** web/src/components/step-configuration/assign-members/useAssignMembersUI.ts

##### Imports

- react
- ./shared

#### Item 208

- **File:** web/src/components/project-configuration/ProjectActivityLog.test.tsx

##### Imports

- @testing-library/react
- @testing-library/user-event
- ./ProjectActivityLog

#### Item 209

- **File:** web/src/components/project-configuration/ProjectActivityLog.tsx

##### Imports

- react
- react-icons/lu
- ../../utils/formatDates
- ../../api/session-api
- ../../stores/canvasSessionStore
- ../../icons/No_activity_log.svg
- ./ProjectActivityLogHeader
- ./ProjectActivityLogDateRangeDialog

#### Item 210

- **File:** web/src/components/project-configuration/ProjectActivityLogDateRangeDialog.tsx

##### Imports

- react
- react-dom

#### Item 211

- **File:** web/src/components/project-configuration/ProjectActivityLogHeader.tsx

##### Imports

- react
- ../AppTooltip

#### Item 212

- **File:** web/src/components/project-configuration/ProjectConfigurationTabs.tsx

##### Imports

- @reinvention-ai/canvas-core
- react
- react-icons/md
- ../../api/session-api
- ../../auth/hooks/useAuth
- ../../auth/types
- ../../components/DuplicateProjectNameDialog
- ../../contexts/ProjectsContext
- ../../icons/arrow-narrow-right.svg
- ../../icons/save-02.svg
- ../../icons/x.svg
- ../../stores/canvasSessionStore
- ../../stores/useEntitySyncStore
- ../TeamMembersManager
- ./ProjectActivityLog
- ./ProjectContext
- ./ProjectGeneral
- ./ProjectProperties
- ./ProjectTeamMembers
- @/utils/customMessageUtils

#### Item 213

- **File:** web/src/components/project-configuration/ProjectContext.tsx

##### Imports

- @reinvention-ai/canvas-core
- react
- react-icons/fi
- react-icons/md
- react-icons/ri
- ../AppTooltip
- ../../api/session-api
- ../../constants/projectLimits
- ../../utils/validation

#### Item 214

- **File:** web/src/components/project-configuration/ProjectDetailsDataView.tsx

##### Imports

- react
- react-icons/fi
- react-icons/ri
- react-router-dom
- ../../api/session-api
- ../../icons/arrow-narrow-right.svg
- ../../icons/x.svg
- ../../router/routes
- ../../stores/useEntitySyncStore
- ../../stores/canvasSessionStore
- ./ProjectActivityLog
- @/utils/formatDates

#### Item 215

- **File:** web/src/components/project-configuration/ProjectGeneral.tsx

##### Imports

- @reinvention-ai/canvas-core
- react
- ../../api/session-api
- ../AppTooltip
- ../../icons/calendar.svg
- ../../utils/validation

#### Item 216

- **File:** web/src/components/project-configuration/ProjectProperties.tsx

##### Imports

- @reinvention-ai/canvas-core
- react
- ../../api/session-api

#### Item 217

- **File:** web/src/components/project-configuration/ProjectTeamMembers.tsx

##### Imports

- react
- ../TeamMembersManager

#### Item 218

- **File:** web/src/components/journey-flow/AddNewPhasePopover.tsx

##### Imports

- react
- react-dom
- react-icons/md

#### Item 219

- **File:** web/src/components/journey-flow/AddNewStepPopover.tsx

##### Imports

- react
- react-dom
- react-icons/md

#### Item 220

- **File:** web/src/components/journey-flow/AddStepNode.tsx

##### Imports

- @xyflow/react
- react
- react-icons/md
- ../../utils/journeyFlowToReactFlow

#### Item 221

- **File:** web/src/components/journey-flow/DiagramPhaseNode.tsx

##### Imports

- @xyflow/react
- react
- ../AppTooltip
- ../../utils/journeyFlowToReactFlow

#### Item 222

- **File:** web/src/components/journey-flow/DiagramStepNode.tsx

##### Imports

- @xyflow/react
- react
- react-router-dom
- react-icons/md
- ../../icons/3dots.svg
- ../../icons/agent.svg
- ../../icons/defined.svg
- ../../icons/edit-02.svg
- ../../icons/forward.svg
- ../../icons/move.svg
- ../../icons/ready-for-execution.svg
- ../../icons/review.svg
- ../../icons/x-close.svg
- ../../stores
- ../../utils/journeyFlowToReactFlow
- ../AppTooltip
- ./StepNodeDropdownMenu

#### Item 223

- **File:** web/src/components/journey-flow/FinishNode.tsx

##### Imports

- @xyflow/react
- react
- ../../utils/assets

#### Item 224

- **File:** web/src/components/journey-flow/HierarchicalJourneyFlowMode.tsx

##### Imports

- @xyflow/react
- react
- react-dom
- react-icons/md
- ../../stores/stepProgressStore
- ../../icons/agent.svg
- ../../icons/defined.svg
- ../../icons/edit-02.svg
- ../../icons/git-merge.svg
- ../../icons/plus.svg
- ../../icons/ready-for-execution.svg
- ../../icons/review.svg
- ../../icons/rows-01.svg
- ../../icons/x-close.svg
- ../AppTooltip
- ../../utils/assets
- ../../utils/journeyFlowTypesV3
- ./PhaseToPhaseEdge
- ./PhaseToStepEdge
- ./StepToStepEdge

#### Item 225

- **File:** web/src/components/journey-flow/HierarchicalJourneyFlowView.tsx

##### Imports

- ../AppTooltip
- react
- react-dom
- react-router-dom
- react-icons/md
- ../../utils/journeyFlowTypesV3
- ../../utils/journeyFlowTypes
- ../../utils/journeyFlowCrud
- ../../utils/assets
- ./HierarchicalJourneyFlowMode
- ../FullScreenMarkdownPreview
- ../../icons/agent.svg
- ../../icons/defined.svg
- ../../icons/edit-02.svg
- ../../icons/ready-for-execution.svg
- ../../icons/review.svg
- ../../icons/x-close.svg
- ../../stores/stepProgressStore
- ../../stores/canvasSessionStore
- ../../stores/useDraftStreamStore
- ../../stores/strategyFlowStore
- @/api/session-api
- ./JourneyFlowEmptyState

#### Item 226

- **File:** web/src/components/journey-flow/JourneyFlowDiagramReactFlowView.tsx

##### Imports

- @reinvention-ai/canvas-core
- @xyflow/react
- react
- react-router-dom
- react-icons/lu
- ../../api/session-api
- ../../stores
- ../../utils/assets
- ../../utils/journeyFlowCrud
- ../../utils/journeyFlowToReactFlow
- ../../utils/journeyFlowTypes
- ./AddNewPhasePopover
- ./AddNewStepPopover
- ../AppTooltip
- ./DiagramPhaseNode
- ./DiagramStepNode
- ./JourneyFlowEmptyState
- ./PhaseToPhaseEdge
- ./PhaseToStepEdge
- ./StepToStepEdge

#### Item 227

- **File:** web/src/components/journey-flow/JourneyFlowEmptyState.tsx

##### Imports

- react
- ../../stores/useCanvasRuntimeStore
- ../../stores/useTabContentStore
- ./JourneyFlowTextEmptyState

#### Item 228

- **File:** web/src/components/journey-flow/JourneyFlowTextEmptyState.tsx

##### Imports

- react
- ../../utils/assets

#### Item 229

- **File:** web/src/components/journey-flow/JourneyFlowView.tsx

##### Imports

- @xyflow/react
- react
- react-dom
- ../../stores
- ../../utils/assets
- ../AppTooltip
- ../../utils/journeyFlowCrud
- ../../utils/journeyFlowToReactFlow
- ../../utils/journeyFlowTypes
- ./FinishNode
- ./PhaseNode
- ./JourneyFlowEmptyState
- ./SingleLineEdge
- ./StartNode
- ./StepNode

#### Item 230

- **File:** web/src/components/journey-flow/PhaseNode.tsx

##### Imports

- @xyflow/react
- react
- ../AppTooltip
- ../../utils/journeyFlowToReactFlow

#### Item 231

- **File:** web/src/components/journey-flow/PhaseToPhaseEdge.tsx

##### Imports

- @xyflow/react
- react

#### Item 232

- **File:** web/src/components/journey-flow/PhaseToStepEdge.tsx

##### Imports

- @xyflow/react
- react

#### Item 233

- **File:** web/src/components/journey-flow/SingleLineEdge.tsx

##### Imports

- @xyflow/react
- react

#### Item 234

- **File:** web/src/components/journey-flow/StartNode.tsx

##### Imports

- @xyflow/react
- react
- ../../utils/assets

#### Item 235

- **File:** web/src/components/journey-flow/StepNode.tsx

##### Imports

- @xyflow/react
- react
- react-icons/md
- ../../icons/agent.svg
- ../../icons/defined.svg
- ../../icons/edit-02.svg
- ../../icons/ready-for-execution.svg
- ../../icons/review.svg
- ../../icons/x-close.svg
- ../../stores
- ../../utils/assets
- ../../utils/journeyFlowToReactFlow
- ../../utils/journeyFlowTypes

#### Item 236

- **File:** web/src/components/journey-flow/StepNodeDropdownMenu.tsx

##### Imports

- react
- react-dom

#### Item 237

- **File:** web/src/components/journey-flow/StepToStepEdge.tsx

##### Imports

- @xyflow/react
- react

#### Item 238

- **File:** web/src/components/journey-flow/index.ts

##### Imports

_No entries found._

#### Item 239

- **File:** web/src/components/journey-flow/useDragToPan.ts

##### Imports

- react

#### Item 240

- **File:** web/src/components/dashboard/MarketplaceDashboard.tsx

##### Imports

- react
- @reinvention-ai/canvas-core
- react-icons/io5
- react-router-dom
- ../../api/session-api
- ../../auth/authUtils
- ../../auth/hooks/useAuth
- ../../hooks/useOpenFavoriteNavigation
- ../../icons/folder-green.svg
- ../AppTooltip
- ../../stores/marketplaceAgentsStore
- ./dashboardOverview

#### Item 241

- **File:** web/src/components/dashboard/dashboardOverview.ts

##### Imports

_No entries found._

#### Item 242

- **File:** web/src/components/chat/MarkdownRenderer.tsx

##### Imports

- react
- react-markdown
- rehype-highlight
- rehype-raw
- remark-gfm
- ../../chat/utils/sanitize
- ../../utils/normalizeMarkdown

#### Item 243

- **File:** web/src/components/chat/StepsRenderer.tsx

##### Imports

_No entries found._

#### Item 244

- **File:** web/src/components/chat/ThinkingThread.tsx

##### Imports

- react
- react-icons/bs
- react-icons/lu

#### Item 245

- **File:** web/src/components/NotificationCenter/NotificationCenter.tsx

##### Imports

- react
- react-dom
- ../../icons/expand.png
- ../../icons/minimize.png
- ../../hooks/useNotificationRealtime
- ../../stores/notificationStore
- ../../types/notifications
- ./NotificationDetail
- ./NotificationFilters
- ./NotificationItem
- ./NotificationSortDropdown

#### Item 246

- **File:** web/src/components/NotificationCenter/NotificationDetail.tsx

##### Imports

- react-router-dom
- ../../api/session-api
- ../../router/routes
- ../../stores/notificationStore
- ../../types/notifications
- ../AppTooltip
- ./notificationIcons

#### Item 247

- **File:** web/src/components/NotificationCenter/NotificationFilters.tsx

##### Imports

- react

#### Item 248

- **File:** web/src/components/NotificationCenter/NotificationItem.tsx

##### Imports

- react
- react-dom
- react-router-dom
- ../../api/session-api
- ../../router/routes
- ../../stores/notificationStore
- ../../types/notifications
- ../AppTooltip
- ./notificationIcons

#### Item 249

- **File:** web/src/components/NotificationCenter/NotificationSortDropdown.tsx

##### Imports

- react
- ../../icons/sort.png
- ../../types/notifications

#### Item 250

- **File:** web/src/components/NotificationCenter/index.ts

##### Imports

_No entries found._

#### Item 251

- **File:** web/src/components/NotificationCenter/notificationIcons.tsx

##### Imports

- react

#### Item 252

- **File:** web/src/chat/utils/sanitize.ts

##### Imports

- dompurify

#### Item 253

- **File:** web/src/chat/components/SafeHtml.tsx

##### Imports

- react
- ../utils/sanitize

#### Item 254

- **File:** web/src/auth/authUtils.ts

##### Imports

- jwt-decode
- ./config/keycloak.config
- ./types

#### Item 255

- **File:** web/src/auth/types.ts

##### Imports

_No entries found._

#### Item 256

- **File:** web/src/auth/utils/pkce.ts

##### Imports

_No entries found._

#### Item 257

- **File:** web/src/auth/services/KeycloakAPI.ts

##### Imports

- ../config/keycloak.config
- ../types

#### Item 258

- **File:** web/src/auth/hooks/useAuth.ts

##### Imports

- react
- ../context/AuthProvider

#### Item 259

- **File:** web/src/auth/hooks/useTokenRefresh.ts

##### Imports

- react
- ../authUtils
- ./useAuth

#### Item 260

- **File:** web/src/auth/context/AuthProvider.tsx

##### Imports

- react
- ../../router/routes
- ../../config/runtime
- ../authUtils
- ../config/keycloak.config
- ../services/KeycloakAPI
- ../types
- ../utils/pkce

#### Item 261

- **File:** web/src/auth/config/keycloak.config.ts

##### Imports

- @/config/runtime

#### Item 262

- **File:** web/src/auth/components/AuthCallback.tsx

##### Imports

- react
- react-router-dom
- ./AuthSkeletonScreen
- ../config/keycloak.config
- ../../router/routes
- ../../utils/assets
- ../authUtils
- ../services/KeycloakAPI
- ../utils/pkce

#### Item 263

- **File:** web/src/auth/components/AuthSkeletonScreen.tsx

##### Imports

- react

#### Item 264

- **File:** web/src/auth/components/ProtectedRoute.tsx

##### Imports

- react
- react-router-dom
- ../../components/Loader
- ../../router/routes
- ../authUtils
- ../hooks/useAuth

#### Item 265

- **File:** web/src/api/canvas-client.ts

##### Imports

- @reinvention-ai/canvas-core

#### Item 266

- **File:** web/src/api/help-assets-api.ts

##### Imports

- ../auth/authUtils
- ../config/runtime
- ../pages/helpSupportData

#### Item 267

- **File:** web/src/api/notifications-api.ts

##### Imports

- ../auth/authUtils
- ../config/runtime
- ../mocks/notificationFixtures
- ../types/notifications

#### Item 268

- **File:** web/src/api/session-api.ts

##### Imports

- react
- ../auth/authUtils
- ../auth/hooks/useAuth
- ../config/runtime
- ../hooks/useSSE
- ../stores/canvasSessionStore
- ../stores/strategyFlowStore
- ../utils/journeyFlowFromApi
- ../utils/journeyFlowTypes
- ../utils/publishedCodeExplorer

#### Item 269

- **File:** web/public/config.js

##### Imports

_No entries found._

#### Item 270

- **File:** web/library/index.ts

##### Imports

_No entries found._

#### Item 271

- **File:** web/library/tailwind.config.js

##### Imports

_No entries found._

#### Item 272

- **File:** web/library/tsup.config.ts

##### Imports

- tsup

#### Item 273

- **File:** web/library/types.ts

##### Imports

_No entries found._

#### Item 274

- **File:** web/library/vitest.config.ts

##### Imports

- vitest/config

#### Item 275

- **File:** web/library/nodes/node-registry.ts

##### Imports

- ./node-types

#### Item 276

- **File:** web/library/nodes/node-types.ts

##### Imports

- ../types

#### Item 277

- **File:** web/library/core/canvas-engine.ts

##### Imports

- ../types

#### Item 278

- **File:** web/library/core/canvas-events.ts

##### Imports

- ../types

#### Item 279

- **File:** web/library/core/canvas-state.ts

##### Imports

- ../types

#### Item 280

- **File:** web/library/connections/connection-types.ts

##### Imports

- ../types

#### Item 281

- **File:** web/library/components/Button.tsx

##### Imports

- react

#### Item 282

- **File:** web/library/components/ChatTextArea.tsx

##### Imports

- react
- ./IconButton
- ./TextArea
- react-icons
- react-icons/md
- ./Dropdown

#### Item 283

- **File:** web/library/components/Dropdown.test.tsx

##### Imports

- @testing-library/react
- @testing-library/user-event
- vitest
- ./Dropdown

#### Item 284

- **File:** web/library/components/Dropdown.tsx

##### Imports

- react
- react-dom

#### Item 285

- **File:** web/library/components/IconButton.tsx

##### Imports

- react
- react-icons
- @reinvention-ai/canvas-core
- react-icons/md

#### Item 286

- **File:** web/library/components/Input.tsx

##### Imports

- react

#### Item 287

- **File:** web/library/components/TextArea.tsx

##### Imports

- react

#### Item 288

- **File:** web/library/components/Toast.tsx

##### Imports

- react
- react-dom
- react-icons/bs

#### Item 289

- **File:** web/library/components/Typography.tsx

##### Imports

- react

#### Item 290

- **File:** web/library/components/EllipseLoader/EllipseLoader.tsx

##### Imports

- react

#### Item 291

- **File:** vscode-fork/tsup.config.ts

##### Imports

- tsup

#### Item 292

- **File:** vscode-fork/vitest.config.ts

##### Imports

- vitest/config

#### Item 293

- **File:** vscode-fork/src/index.ts

##### Imports

_No entries found._

#### Item 294

- **File:** vscode-fork/src/types.ts

##### Imports

_No entries found._

#### Item 295

- **File:** vscode-fork/src/extension/activation.ts

##### Imports

- ../types

#### Item 296

- **File:** vscode-fork/src/extension/commands.ts

##### Imports

- ../types

#### Item 297

- **File:** vscode-fork/src/editor/editor-sync.ts

##### Imports

- ../types

#### Item 298

- **File:** vscode-fork/src/canvas/canvas-panel.ts

##### Imports

- ../types

#### Item 299

- **File:** vscode-fork/src/canvas/canvas-provider.ts

##### Imports

- ./canvas-panel

#### Item 300

- **File:** notification/service/tests/__init__.py

##### Imports

_No entries found._

#### Item 301

- **File:** notification/service/tests/conftest.py

##### Imports

- asyncio
- pytest
- httpx
- app.main
- app.db.session

#### Item 302

- **File:** notification/service/tests/test_api_notifications.py

##### Imports

- datetime
- types
- uuid
- pytest
- httpx
- app.api.v1

#### Item 303

- **File:** notification/service/app/__init__.py

##### Imports

_No entries found._

#### Item 304

- **File:** notification/service/app/config.py

##### Imports

- json
- typing
- urllib.parse
- pydantic
- pydantic_settings

#### Item 305

- **File:** notification/service/app/dependencies.py

##### Imports

- typing
- sqlalchemy.ext.asyncio
- .db.session

#### Item 306

- **File:** notification/service/app/main.py

##### Imports

- asyncio
- logging
- collections.abc
- contextlib
- fastapi
- fastapi.middleware.cors
- .api.v1.router
- .config
- .services.kafka_consumer_worker
- .ws.notifications

#### Item 307

- **File:** notification/service/app/security.py

##### Imports

- __future__
- asyncio
- logging
- time
- httpx
- jose
- jose.exceptions
- .config

#### Item 308

- **File:** notification/service/app/ws/__init__.py

##### Imports

_No entries found._

#### Item 309

- **File:** notification/service/app/ws/notifications.py

##### Imports

- json
- logging
- collections
- typing
- fastapi
- ..security

#### Item 310

- **File:** notification/service/app/services/__init__.py

##### Imports

_No entries found._

#### Item 311

- **File:** notification/service/app/services/kafka_consumer_worker.py

##### Imports

- asyncio
- logging
- typing
- uuid
- ..config
- ..db.session
- ..models.notification
- ..ws.notifications
- reinvention_notifications

#### Item 312

- **File:** notification/service/app/services/notification_service.py

##### Imports

- logging
- datetime
- typing
- uuid
- sqlalchemy
- sqlalchemy.ext.asyncio
- sqlalchemy.orm
- ..models.notification
- ..schemas.notification

#### Item 313

- **File:** notification/service/app/schemas/__init__.py

##### Imports

_No entries found._

#### Item 314

- **File:** notification/service/app/schemas/notification.py

##### Imports

- datetime
- typing
- uuid
- pydantic

#### Item 315

- **File:** notification/service/app/models/__init__.py

##### Imports

_No entries found._

#### Item 316

- **File:** notification/service/app/models/notification.py

##### Imports

- datetime
- uuid
- sqlalchemy
- sqlalchemy.dialects.postgresql
- sqlalchemy.orm

#### Item 317

- **File:** notification/service/app/db/__init__.py

##### Imports

_No entries found._

#### Item 318

- **File:** notification/service/app/db/init_db.py

##### Imports

- logging
- pathlib
- alembic
- alembic.config
- sqlalchemy.exc
- sqlalchemy
- ..models.notification
- ..config

#### Item 319

- **File:** notification/service/app/db/session.py

##### Imports

- urllib.parse
- sqlalchemy.ext.asyncio
- sqlalchemy.orm
- ..config

#### Item 320

- **File:** notification/service/app/db/migrations/env.py

##### Imports

- logging.config
- sqlalchemy
- alembic
- app.models.notification

#### Item 321

- **File:** notification/service/app/db/migrations/versions/001_initial_schema.py

##### Imports

- alembic
- sqlalchemy
- sqlalchemy.dialects

#### Item 322

- **File:** notification/service/app/api/__init__.py

##### Imports

_No entries found._

#### Item 323

- **File:** notification/service/app/api/v1/__init__.py

##### Imports

_No entries found._

#### Item 324

- **File:** notification/service/app/api/v1/notifications.py

##### Imports

- logging
- dataclasses
- typing
- uuid
- fastapi
- sqlalchemy.ext.asyncio
- ...config
- ...dependencies
- ...security
- ...schemas.notification
- ...services.notification_service

#### Item 325

- **File:** notification/service/app/api/v1/router.py

##### Imports

- fastapi
- .notifications

#### Item 326

- **File:** notification/library/example_publisher.py

##### Imports

- asyncio
- reinvention_notifications

#### Item 327

- **File:** notification/library/producer_examples.py

##### Imports

- __future__
- asyncio
- sys
- typing
- reinvention_notifications

#### Item 328

- **File:** notification/library/tests/__init__.py

##### Imports

_No entries found._

#### Item 329

- **File:** notification/library/tests/test_models.py

##### Imports

- reinvention_notifications

#### Item 330

- **File:** notification/library/reinvention_notifications/__init__.py

##### Imports

- .config
- .consumer
- .exceptions
- .models
- .publisher

#### Item 331

- **File:** notification/library/reinvention_notifications/config.py

##### Imports

- __future__
- json
- pydantic
- pydantic_settings

#### Item 332

- **File:** notification/library/reinvention_notifications/consumer.py

##### Imports

- __future__
- logging
- collections.abc
- aiokafka
- .config
- .exceptions
- .models
- .serializers

#### Item 333

- **File:** notification/library/reinvention_notifications/exceptions.py

##### Imports

_No entries found._

#### Item 334

- **File:** notification/library/reinvention_notifications/models.py

##### Imports

- __future__
- uuid
- datetime
- enum
- pydantic

#### Item 335

- **File:** notification/library/reinvention_notifications/publisher.py

##### Imports

- __future__
- logging
- typing
- aiokafka
- .config
- .exceptions
- .retry
- .serializers
- .models

#### Item 336

- **File:** notification/library/reinvention_notifications/retry.py

##### Imports

- __future__
- asyncio
- logging
- collections.abc
- typing

#### Item 337

- **File:** notification/library/reinvention_notifications/serializers.py

##### Imports

- __future__
- json
- typing
- .exceptions
- .models

#### Item 338

- **File:** backend/canvas_schema.sql

##### Imports

_No entries found._

#### Item 339

- **File:** backend/tests/test_ask_mode_icon_markdown.py

##### Imports

- unittest
- app.helpers.streaming_event_handlers

#### Item 340

- **File:** backend/tests/test_audit_service.py

##### Imports

- unittest
- app.services.audit_service

#### Item 341

- **File:** backend/tests/test_help_support_service.py

##### Imports

- unittest
- datetime
- unittest.mock
- app.core.config
- app.services.help_support_service

#### Item 342

- **File:** backend/tests/test_notification_helper.py

##### Imports

- dataclasses
- app.helpers.notification_helper

#### Item 343

- **File:** backend/tests/test_project_audit_events.py

##### Imports

- asyncio
- unittest
- uuid
- unittest.mock
- app.api.v1

#### Item 344

- **File:** backend/tests/test_security.py

##### Imports

- unittest
- unittest.mock
- fastapi.security
- app.core

#### Item 345

- **File:** backend/tests/test_smoke.py

##### Imports

- unittest
- datetime
- app.models.health
- app.utils.ids
- app.utils.time

#### Item 346

- **File:** backend/tests/test_worklist_api.py

##### Imports

- unittest
- datetime
- unittest.mock
- uuid
- fastapi
- fastapi.testclient
- app.api.exceptions
- app.api.v1
- app.models.worklist

#### Item 347

- **File:** backend/tests/test_worklist_filters.py

##### Imports

- json
- unittest
- unittest.mock
- uuid
- app.models.worklist
- app.services.worklist_service
- app.api.exceptions

#### Item 348

- **File:** backend/tests/test_worklist_filters_integration.py

##### Imports

- os
- unittest
- requests
- time
- sys

#### Item 349

- **File:** backend/tests/test_worklist_service.py

##### Imports

- unittest
- datetime
- unittest.mock
- uuid
- app.api.exceptions
- app.models.worklist
- app.services.worklist_service

#### Item 350

- **File:** backend/src/app/main.py

##### Imports

- asyncio
- logging
- collections.abc
- contextlib
- os
- pathlib
- fastapi
- fastapi.middleware.cors
- fastapi.responses
- fastapi.staticfiles
- app.api.router
- app.core.config
- app.core.logging
- app.db.init_db
- app.middleware.auth_api_key
- uvicorn

#### Item 351

- **File:** backend/src/app/utils/__init__.py

##### Imports

_No entries found._

#### Item 352

- **File:** backend/src/app/utils/em_poller.py

##### Imports

- __future__
- time
- asyncio
- logging
- typing
- httpx
- requests

#### Item 353

- **File:** backend/src/app/utils/file_validation.py

##### Imports

- __future__
- logging
- pathlib
- typing
- fastapi
- app.core.config

#### Item 354

- **File:** backend/src/app/utils/gitlab_client.py

##### Imports

- json
- logging
- urllib.parse
- requests

#### Item 355

- **File:** backend/src/app/utils/ids.py

##### Imports

- uuid

#### Item 356

- **File:** backend/src/app/utils/keycloak.py

##### Imports

- logging
- functools
- requests
- httpx
- jose
- jose.exceptions
- app.core.config
- app.core.keycloak_config

#### Item 357

- **File:** backend/src/app/utils/minio_client.py

##### Imports

- io
- logging
- typing
- boto3
- botocore.config
- minio
- minio.error

#### Item 358

- **File:** backend/src/app/utils/time.py

##### Imports

- datetime

#### Item 359

- **File:** backend/src/app/services/__init__.py

##### Imports

_No entries found._

#### Item 360

- **File:** backend/src/app/services/artifact_service.py

##### Imports

- asyncio
- json
- logging
- tempfile
- collections.abc
- datetime
- functools
- io
- typing
- uuid
- httpx
- fastapi
- app.core.config
- sqlmodel
- app.db.engine
- app.db.models
- app.services.chat_service
- app.utils.minio_client
- app.utils.keycloak
- app.utils.em_poller

#### Item 361

- **File:** backend/src/app/services/audit_service.py

##### Imports

- json
- logging
- datetime
- typing
- uuid
- psycopg.rows
- app.db.postgres

#### Item 362

- **File:** backend/src/app/services/chat_service.py

##### Imports

- asyncio
- json
- logging
- time
- uuid
- collections.abc
- datetime
- typing
- re
- httpx
- sqlalchemy
- sqlmodel
- app.api.exceptions
- app.core.config
- app.db.engine
- app.db.models
- app.services.journey_service
- app.helpers.utils
- app.helpers.visualization_helpers
- app.helpers.streaming_helpers
- app.helpers.conversation_helpers
- app.helpers.journey_helpers
- app.helpers.response_formatter
- app.helpers.streaming_event_handlers
- app.services.chat_summary_service
- app.services.reasoning_service
- app.core.llm_client
- app.utils.keycloak
- app.helpers.ih_debug_logger
- html

#### Item 363

- **File:** backend/src/app/services/chat_summary_service.py

##### Imports

- json
- logging
- collections.abc
- datetime
- typing
- uuid
- sqlmodel
- app.db.engine
- app.db.models
- app.helpers.conversation_helpers
- app.services.tools_service

#### Item 364

- **File:** backend/src/app/services/earlyaccess_service.py

##### Imports

- logging
- typing
- sqlmodel
- app.api.exceptions
- app.db.engine
- app.db.models

#### Item 365

- **File:** backend/src/app/services/favorites_service.py

##### Imports

- logging
- datetime
- typing
- uuid
- sqlmodel
- app.api.exceptions
- app.db.engine
- app.db.models
- app.models.favorite
- app.services.project_service

#### Item 366

- **File:** backend/src/app/services/files_service.py

##### Imports

- base64
- binascii
- io
- logging
- mimetypes
- pathlib
- urllib.parse
- zipfile
- collections
- requests
- app.core.config
- app.models.files
- app.utils.gitlab_client
- app.utils.minio_client

#### Item 367

- **File:** backend/src/app/services/help_support_service.py

##### Imports

- __future__
- logging
- mimetypes
- datetime
- typing
- boto3
- botocore.client
- botocore.exceptions
- app.core.config

#### Item 368

- **File:** backend/src/app/services/ih_service.py

##### Imports

- logging
- typing
- httpx
- fastapi
- app.core.config
- app.utils.keycloak

#### Item 369

- **File:** backend/src/app/services/journey_service.py

##### Imports

- logging
- typing
- uuid
- datetime
- sqlmodel
- sqlalchemy
- app.api.exceptions
- app.db.engine
- app.db.models
- app.helpers.journey_helpers

#### Item 370

- **File:** backend/src/app/services/keycloak_admin_service.py

##### Imports

- __future__
- logging
- time
- requests
- app.core.config
- app.core.keycloak_config
- app.models.project

#### Item 371

- **File:** backend/src/app/services/marketplace_service.py

##### Imports

- json
- logging
- typing
- httpx
- app.api.exceptions
- app.core.config

#### Item 372

- **File:** backend/src/app/services/project_context_service.py

##### Imports

- json
- logging
- os
- re
- datetime
- pathlib
- typing
- uuid
- requests
- fastapi
- sqlmodel
- time
- app.api.exceptions
- app.core.config
- app.core.security
- app.db.engine
- app.db.models
- app.utils.minio_client
- app.utils.em_poller

#### Item 373

- **File:** backend/src/app/services/project_service.py

##### Imports

- contextlib
- logging
- uuid
- psycopg.rows
- sqlalchemy
- sqlalchemy.exc
- sqlmodel
- app.api.exceptions
- app.db.models
- app.db.postgres
- app.db.engine
- app.models.project
- app.models.project_context
- app.services.worklist_service
- datetime
- typing

#### Item 374

- **File:** backend/src/app/services/project_service_new.py

##### Imports

- logging
- os
- re
- datetime
- typing
- uuid
- requests
- fastapi
- sqlalchemy
- sqlmodel
- app.api.exceptions
- app.core.security
- app.db.engine
- app.db.models
- app.models.project
- app.models.project_new
- app.services.project_service

#### Item 375

- **File:** backend/src/app/services/reasoning_service.py

##### Imports

- json
- logging
- re
- typing
- uuid
- sqlmodel
- app.core.llm_client
- app.db.engine
- app.db.models

#### Item 376

- **File:** backend/src/app/services/tools_service.py

##### Imports

- json
- logging
- uuid
- datetime
- urllib.parse
- langchain_mcp_adapters.client
- fastapi
- app.core.config
- app.utils.minio_client
- app.utils.keycloak
- app.helpers.conversation_helpers

#### Item 377

- **File:** backend/src/app/services/user_service.py

##### Imports

- datetime
- typing
- sqlalchemy.exc
- sqlmodel
- app.db.models
- app.models.user

#### Item 378

- **File:** backend/src/app/services/visualization_service.py

##### Imports

- typing
- uuid
- sqlmodel
- sqlalchemy
- app.db.models

#### Item 379

- **File:** backend/src/app/services/worklist_service.py

##### Imports

- contextlib
- logging
- datetime
- uuid
- psycopg.rows
- app.api.exceptions
- app.db.postgres
- app.models.worklist

#### Item 380

- **File:** backend/src/app/models/__init__.py

##### Imports

_No entries found._

#### Item 381

- **File:** backend/src/app/models/audit.py

##### Imports

- datetime
- typing
- uuid
- pydantic

#### Item 382

- **File:** backend/src/app/models/auth.py

##### Imports

- pydantic

#### Item 383

- **File:** backend/src/app/models/chat.py

##### Imports

- datetime
- typing
- uuid
- pydantic

#### Item 384

- **File:** backend/src/app/models/early_access.py

##### Imports

- uuid
- datetime
- pydantic

#### Item 385

- **File:** backend/src/app/models/errors.py

##### Imports

- typing
- pydantic

#### Item 386

- **File:** backend/src/app/models/favorite.py

##### Imports

- __future__
- datetime
- typing
- uuid
- pydantic

#### Item 387

- **File:** backend/src/app/models/files.py

##### Imports

- pydantic

#### Item 388

- **File:** backend/src/app/models/health.py

##### Imports

- datetime
- pydantic

#### Item 389

- **File:** backend/src/app/models/help_support.py

##### Imports

- pydantic

#### Item 390

- **File:** backend/src/app/models/journey.py

##### Imports

- __future__
- datetime
- enum
- typing
- uuid
- pydantic

#### Item 391

- **File:** backend/src/app/models/project.py

##### Imports

- __future__
- datetime
- typing
- uuid
- pydantic
- app.models.project_context

#### Item 392

- **File:** backend/src/app/models/project_context.py

##### Imports

- datetime
- typing
- uuid
- pydantic

#### Item 393

- **File:** backend/src/app/models/project_new.py

##### Imports

- datetime
- typing
- uuid
- pydantic
- app.models.project

#### Item 394

- **File:** backend/src/app/models/tools.py

##### Imports

- pydantic
- typing

#### Item 395

- **File:** backend/src/app/models/user.py

##### Imports

- datetime
- typing
- pydantic

#### Item 396

- **File:** backend/src/app/models/visualization.py

##### Imports

- __future__
- datetime
- uuid
- pydantic
- typing

#### Item 397

- **File:** backend/src/app/models/worklist.py

##### Imports

- __future__
- datetime
- enum
- uuid
- pydantic

#### Item 398

- **File:** backend/src/app/middleware/__init__.py

##### Imports

- .auth_api_key

#### Item 399

- **File:** backend/src/app/middleware/auth_api_key.py

##### Imports

- logging
- collections.abc
- fastapi
- fastapi.responses
- starlette.middleware.base

#### Item 400

- **File:** backend/src/app/helpers/__init__.py

##### Imports

_No entries found._

#### Item 401

- **File:** backend/src/app/helpers/conversation_helpers.py

##### Imports

- logging
- datetime
- uuid
- sqlmodel
- app.api.exceptions
- app.db.engine
- app.db.models

#### Item 402

- **File:** backend/src/app/helpers/ih_debug_logger.py

##### Imports

- json
- logging
- os

#### Item 403

- **File:** backend/src/app/helpers/journey_helpers.py

##### Imports

- logging
- json
- copy
- typing
- uuid
- datetime
- re
- sqlmodel
- app.db.engine
- app.db.models
- app.services.journey_service
- app.helpers.step_models

#### Item 404

- **File:** backend/src/app/helpers/notification_helper.py

##### Imports

- __future__
- asyncio
- logging
- typing
- sqlmodel
- app.db.models
- app.db.postgres
- app.core.config
- reinvention_notifications
- reinvention_notifications.config

#### Item 405

- **File:** backend/src/app/helpers/response_formatter.py

##### Imports

- json
- logging
- re
- collections.abc
- app.core.llm_client

#### Item 406

- **File:** backend/src/app/helpers/step_models.py

##### Imports

- __future__
- typing
- pydantic
- json
- uuid

#### Item 407

- **File:** backend/src/app/helpers/streaming_event_handlers.py

##### Imports

- json
- logging
- uuid
- re
- os
- typing
- urllib.parse
- app.helpers.journey_helpers
- app.helpers.streaming_helpers
- app.helpers.tool_response_handlers
- app.core.llm_client
- .

#### Item 408

- **File:** backend/src/app/helpers/streaming_helpers.py

##### Imports

- re
- uuid
- json
- os
- random
- pathlib
- typing
- app.helpers.step_models
- app.helpers.utils

#### Item 409

- **File:** backend/src/app/helpers/tool_response_handlers.py

##### Imports

- copy
- json
- logging
- typing
- app.core.llm_client

#### Item 410

- **File:** backend/src/app/helpers/utils.py

##### Imports

- re
- typing

#### Item 411

- **File:** backend/src/app/helpers/visualization_helpers.py

##### Imports

- json
- logging
- uuid
- copy
- re
- typing
- datetime
- urllib.parse
- sqlmodel
- app.db.engine
- app.db.models
- app.services.visualization_service

#### Item 412

- **File:** backend/src/app/db/__init__.py

##### Imports

_No entries found._

#### Item 413

- **File:** backend/src/app/db/engine.py

##### Imports

- sqlmodel
- app.core.config
- sqlalchemy.engine

#### Item 414

- **File:** backend/src/app/db/init_db.py

##### Imports

- logging
- os
- sqlmodel
- sqlalchemy
- sqlalchemy.sql
- app.db.engine
- app.db

#### Item 415

- **File:** backend/src/app/db/models.py

##### Imports

- datetime
- typing
- uuid
- sqlmodel
- sqlalchemy
- sqlalchemy.dialects.postgresql
- pydantic
- sqlalchemy.orm

#### Item 416

- **File:** backend/src/app/db/postgres.py

##### Imports

- logging
- app.core.config
- psycopg

#### Item 417

- **File:** backend/src/app/db/seed.py

##### Imports

- json
- logging
- app.db.postgres

#### Item 418

- **File:** backend/src/app/core/__init__.py

##### Imports

_No entries found._

#### Item 419

- **File:** backend/src/app/core/config.py

##### Imports

- json
- enum
- typing
- pydantic
- pydantic_settings

#### Item 420

- **File:** backend/src/app/core/keycloak_config.py

##### Imports

- os
- dotenv

#### Item 421

- **File:** backend/src/app/core/lifespan.py

##### Imports

- collections.abc
- contextlib
- typing

#### Item 422

- **File:** backend/src/app/core/llm_client.py

##### Imports

- app.core.llm_client
- json
- logging
- collections.abc
- typing
- httpx
- app.core.config

#### Item 423

- **File:** backend/src/app/core/logging.py

##### Imports

- logging
- sys

#### Item 424

- **File:** backend/src/app/core/security.py

##### Imports

- logging
- os
- collections.abc
- requests
- fastapi
- fastapi.security
- app.utils.keycloak
- app.services.keycloak_admin_service

#### Item 425

- **File:** backend/src/app/api/__init__.py

##### Imports

_No entries found._

#### Item 426

- **File:** backend/src/app/api/exceptions.py

##### Imports

- typing

#### Item 427

- **File:** backend/src/app/api/router.py

##### Imports

- fastapi
- .v1

#### Item 428

- **File:** backend/src/app/api/v1/__init__.py

##### Imports

_No entries found._

#### Item 429

- **File:** backend/src/app/api/v1/artifacts.py

##### Imports

- logging
- uuid
- fastapi
- fastapi.responses
- fastapi.security
- app.core.config
- app.core.security
- app.services.artifact_service
- app.services.chat_service
- app.utils.file_validation
- app.utils.minio_client

#### Item 430

- **File:** backend/src/app/api/v1/audit.py

##### Imports

- logging
- datetime
- uuid
- fastapi
- fastapi.security
- psycopg.rows
- app.core.security
- app.db.postgres
- app.models.audit

#### Item 431

- **File:** backend/src/app/api/v1/chat.py

##### Imports

- json
- logging
- uuid
- fastapi
- fastapi.responses
- fastapi.security
- app.api.exceptions
- app.core.security
- app.models.chat
- app.services.chat_service
- app.services.project_service_new
- app.services.audit_service

#### Item 432

- **File:** backend/src/app/api/v1/chat_summary.py

##### Imports

- logging
- datetime
- typing
- uuid
- fastapi
- fastapi.security
- app.core.security
- app.services.chat_service
- app.services.chat_summary_service

#### Item 433

- **File:** backend/src/app/api/v1/early_access.py

##### Imports

- logging
- fastapi
- app.api.exceptions
- app.models.early_access
- app.services.earlyaccess_service

#### Item 434

- **File:** backend/src/app/api/v1/favorites.py

##### Imports

- logging
- fastapi
- fastapi.security
- app.api.exceptions
- app.core.security
- app.models.favorite
- app.services.favorites_service

#### Item 435

- **File:** backend/src/app/api/v1/files.py

##### Imports

- fastapi
- fastapi.security
- app.api.exceptions
- app.core.security
- app.models.files
- app.services.journey_service
- app.services.files_service

#### Item 436

- **File:** backend/src/app/api/v1/health.py

##### Imports

- logging
- datetime
- fastapi
- app.db.postgres
- app.models.health

#### Item 437

- **File:** backend/src/app/api/v1/help_support.py

##### Imports

- __future__
- logging
- re
- typing
- botocore.exceptions
- fastapi
- fastapi.responses
- fastapi.security
- app.core.security
- app.models.help_support
- app.services.help_support_service

#### Item 438

- **File:** backend/src/app/api/v1/ih_models.py

##### Imports

- json
- logging
- httpx
- fastapi
- fastapi.security
- app.core.security
- app.services.chat_service

#### Item 439

- **File:** backend/src/app/api/v1/integration_hub.py

##### Imports

- json
- logging
- httpx
- fastapi
- fastapi.security
- app.core.security
- app.services.ih_service

#### Item 440

- **File:** backend/src/app/api/v1/journey.py

##### Imports

- logging
- json
- difflib
- httpx
- uuid
- fastapi
- fastapi.responses
- fastapi.security
- app.models.journey
- app.core.config
- app.api.exceptions
- app.core.security
- app.services.audit_service
- app.services.chat_service
- app.services.journey_service
- app.services.worklist_service
- app.helpers.journey_helpers
- app.utils.keycloak

#### Item 441

- **File:** backend/src/app/api/v1/marketplace.py

##### Imports

- logging
- fastapi
- fastapi.security
- app.api.exceptions
- app.core.security
- app.services.marketplace_service

#### Item 442

- **File:** backend/src/app/api/v1/project.py

##### Imports

- logging
- json
- re
- datetime
- pathlib
- uuid
- fastapi
- pydantic
- fastapi.security
- minio.error
- psycopg.rows
- starlette.concurrency
- app.api.exceptions
- app.core.config
- app.core.security
- app.db.postgres
- app.models.project
- app.models.project_new
- app.services.keycloak_admin_service
- app.services.project_service
- app.services.project_service_new
- app.models.audit
- app.services.audit_service
- app.helpers.notification_helper
- app.utils.file_validation
- app.utils.minio_client

#### Item 443

- **File:** backend/src/app/api/v1/project_context.py

##### Imports

- json
- logging
- typing
- uuid
- fastapi
- fastapi.concurrency
- fastapi.security
- app.api.exceptions
- app.core.security
- app.models.project_context
- app.services.project_context_service
- app.services.audit_service
- app.utils.file_validation

#### Item 444

- **File:** backend/src/app/api/v1/steps.py

##### Imports

- __future__
- logging
- datetime
- uuid
- fastapi
- fastapi.security
- psycopg.rows
- app.models.audit
- app.services.audit_service
- app.core.security
- app.db.postgres

#### Item 445

- **File:** backend/src/app/api/v1/tools.py

##### Imports

- logging
- uuid
- fastapi
- fastapi.security
- app.core.security
- app.models.tools
- app.services.artifact_service
- app.services.tools_service

#### Item 446

- **File:** backend/src/app/api/v1/users.py

##### Imports

- logging
- fastapi
- fastapi.security
- sqlmodel
- app.core.security
- app.db.engine
- app.models.user
- app.services.user_service
- app.utils.keycloak

#### Item 447

- **File:** backend/src/app/api/v1/visualization.py

##### Imports

- logging
- uuid
- fastapi
- fastapi.security
- app.core.security
- app.models.visualization
- app.services.visualization_service
- sqlmodel
- app.db.engine

#### Item 448

- **File:** backend/src/app/api/v1/worklist.py

##### Imports

- contextlib
- logging
- uuid
- fastapi
- fastapi.security
- psycopg.rows
- app.api.exceptions
- app.core.security
- app.db.postgres
- app.models.worklist
- app.services.worklist_service
- app.helpers.notification_helper
- app.services.audit_service

#### Item 449

- **File:** backend/migrations/env.py

##### Imports

- os
- sys
- warnings
- logging.config
- urllib.parse
- alembic
- dotenv
- sqlalchemy
- sqlalchemy.exc
- sqlmodel
- app.db
- alembic.autogenerate
- sqlmodel.sql.sqltypes

#### Item 450

- **File:** backend/migrations/versions_backup/0001_initial_full_schema.py

##### Imports

- alembic
- sqlalchemy
- sqlalchemy.dialects

#### Item 451

- **File:** backend/migrations/versions_backup/0dbefd93031e_add_audit_table.py

##### Imports

- typing
- alembic
- sqlalchemy
- sqlmodel.sql.sqltypes

#### Item 452

- **File:** backend/migrations/versions_backup/1db5c86c9f4a_add_is_deleted_and_deleted_at_to_chat_.py

##### Imports

- typing
- alembic
- sqlalchemy
- sqlmodel.sql.sqltypes

#### Item 453

- **File:** backend/migrations/versions_backup/2625916557e4_add_chain_of_thought_jsonb_column_to_.py

##### Imports

- typing
- alembic
- sqlalchemy
- sqlmodel.sql.sqltypes

#### Item 454

- **File:** backend/migrations/versions_backup/4f2c8d1a9b6e_add_phase_and_chat_fields_to_worklist.py

##### Imports

- typing
- alembic
- sqlalchemy

#### Item 455

- **File:** backend/migrations/versions_backup/503b79054b12_deprioritize_project_id_from_apis.py

##### Imports

- typing
- alembic
- sqlalchemy
- sqlmodel.sql.sqltypes

#### Item 456

- **File:** backend/migrations/versions_backup/5c51d506235f_added_title_for_chat_session.py

##### Imports

- typing
- alembic
- sqlalchemy

#### Item 457

- **File:** backend/migrations/versions_backup/7c1f9e4b2a6d_merge_audit_and_user_heads.py

##### Imports

- typing

#### Item 458

- **File:** backend/migrations/versions_backup/8a9c1e2b3f4d_add_project_scope_client_model_fields.py

##### Imports

- typing
- alembic
- sqlalchemy
- sqlalchemy.dialects

#### Item 459

- **File:** backend/migrations/versions_backup/98532f2d006a_sync_models_with_database.py

##### Imports

- typing
- alembic
- sqlalchemy

#### Item 460

- **File:** backend/migrations/versions_backup/a3f7c9d2e1b5_add_agent_tool_columns_to_favorite.py

##### Imports

- typing
- alembic
- sqlalchemy

#### Item 461

- **File:** backend/migrations/versions_backup/b4a1c7e9f230_add_time_taken_ms_to_conversation_history.py

##### Imports

- typing
- alembic
- sqlalchemy

#### Item 462

- **File:** backend/migrations/versions_backup/b6d9a2e14c7f_convert_project_scope_fields_to_jsonb.py

##### Imports

- typing
- alembic
- sqlalchemy

#### Item 463

- **File:** backend/migrations/versions_backup/c31c2c9de8aa_merge_all_current_heads.py

##### Imports

- typing

#### Item 464

- **File:** backend/migrations/versions_backup/c7e4f1a2b8d0_add_mcp_ui_to_conversation_history.py

##### Imports

- typing
- alembic
- sqlalchemy

#### Item 465

- **File:** backend/migrations/versions_backup/d4b2e8f1a7c3_add_tenant_id_to_journey_tables.py

##### Imports

- typing
- alembic
- sqlalchemy

#### Item 466

- **File:** backend/migrations/versions_backup/d91e7f3c4a21_create_worklist_task_table.py

##### Imports

- typing
- alembic
- sqlalchemy
- sqlalchemy.dialects

#### Item 467

- **File:** backend/migrations/versions_backup/e10f8a2c5b34_add_missing_worklist_task_columns.py

##### Imports

- typing
- alembic
- sqlalchemy
- sqlalchemy.dialects

#### Item 468

- **File:** backend/migrations/versions_backup/f1204ced8cfc_add_document_storage_fields_to_.py

##### Imports

- typing
- alembic
- sqlalchemy

#### Item 469

- **File:** backend/migrations/versions_backup/f15ac4e66dc4_user_table_updates.py

##### Imports

- typing
- alembic
- sqlalchemy
- sqlmodel.sql.sqltypes
- sqlalchemy.dialects

#### Item 470

- **File:** backend/migrations/versions_backup/f5e9a2c1d3b7_create_user_table.py

##### Imports

- typing
- alembic
- sqlalchemy

#### Item 471

- **File:** backend/migrations/versions_backup/ff_fix_composite_user_fks.py

##### Imports

- typing
- alembic
- sqlalchemy

#### Item 472

- **File:** backend/migrations/versions_backup/merge_0dbef_f5e9.py

##### Imports

- typing
- alembic

#### Item 473

- **File:** backend/migrations/versions/019f5b5cae53_change_ingestion_id_from_string_to_.py

##### Imports

- typing
- alembic

#### Item 474

- **File:** backend/migrations/versions/0440942b922c_baseline_schema.py

##### Imports

- typing
- alembic

#### Item 475

- **File:** backend/migrations/versions/3a7f1c2e8b94_add_summary_columns_to_journey.py

##### Imports

- typing
- sqlalchemy
- alembic

#### Item 476

- **File:** backend/migrations/versions/4b8d1c6f9e2a_add_early_access_request_table.py

##### Imports

- typing
- sqlalchemy
- alembic

#### Item 477

- **File:** backend/migrations/versions/6630120347ce_added_role_industry_and_function_column.py

##### Imports

- typing
- alembic
- sqlalchemy
- sqlmodel.sql.sqltypes
- sqlalchemy.dialects

#### Item 478

- **File:** backend/migrations/versions/9f3e2d1c4b6a_merge_chat_session_and_buyer_persona_heads.py

##### Imports

- typing

#### Item 479

- **File:** backend/migrations/versions/a1b2c3d4e5f6_add_mode_to_conversation_history.py

##### Imports

- typing
- sqlalchemy
- alembic

#### Item 480

- **File:** backend/migrations/versions/b7c9d1e2f3a4_add_source_type_and_repo_config_to_journey.py

##### Imports

- typing
- sqlalchemy
- alembic

#### Item 481

- **File:** backend/migrations/versions/c9d8e7f6a5b4_add_created_from_to_chat_session.py

##### Imports

- typing
- sqlalchemy
- alembic

#### Item 482

- **File:** backend/migrations/versions/df3b4fad13bf_add_journey_template_table.py

##### Imports

- typing
- alembic
- sqlalchemy
- sqlmodel.sql.sqltypes
- sqlalchemy.dialects

#### Item 483

- **File:** backend/migrations/versions/e1dba538d05c_add_execution_payload_column_in_journey_.py

##### Imports

- typing
- alembic
- sqlalchemy
- sqlmodel.sql.sqltypes
- sqlalchemy.dialects

#### Item 484

- **File:** backend/migrations/versions/e286adc66a97_removed_function_added_buyer_persona.py

##### Imports

- typing
- alembic
- sqlalchemy
- sqlmodel.sql.sqltypes
- sqlalchemy.dialects

#### Item 485

- **File:** backend/migrations/versions/ec7fd1454801_add_location_column_to_early_access_.py

##### Imports

- typing
- alembic
- sqlalchemy
- sqlmodel.sql.sqltypes
- sqlalchemy.dialects

#### Item 486

- **File:** backend/migrations/versions/f1a2b3c4d5e6_merge_heads.py

##### Imports

- typing

### Api Catalog

#### Item 1

- **Method:** POST

- **Path:** /api/chat/sessions

- **Source:** web/src/hooks/useSession.ts

#### Item 2

- **Method:** GET

- **Path:** /api/canvas?page=${page}&page_size=${pageSize}

- **Source:** web/src/api/canvas-client.ts

#### Item 3

- **Method:** POST

- **Path:** /api/canvas

- **Source:** web/src/api/canvas-client.ts

#### Item 4

- **Method:** GET

- **Path:** /api/canvas/${id}

- **Source:** web/src/api/canvas-client.ts

#### Item 5

- **Method:** PUT

- **Path:** /api/canvas/${id}

- **Source:** web/src/api/canvas-client.ts

#### Item 6

- **Method:** DELETE

- **Path:** /api/canvas/${id}

- **Source:** web/src/api/canvas-client.ts

#### Item 7

- **Method:** POST

- **Path:** /api/canvas/${id}/duplicate

- **Source:** web/src/api/canvas-client.ts

#### Item 8

- **Method:** POST

- **Path:** /api/nodes/${canvasId}

- **Source:** web/src/api/canvas-client.ts

#### Item 9

- **Method:** PUT

- **Path:** /api/nodes/${canvasId}/${nodeId}

- **Source:** web/src/api/canvas-client.ts

#### Item 10

- **Method:** DELETE

- **Path:** /api/nodes/${canvasId}/${nodeId}

- **Source:** web/src/api/canvas-client.ts

#### Item 11

- **Method:** POST

- **Path:** /api/connections/${canvasId}

- **Source:** web/src/api/canvas-client.ts

#### Item 12

- **Method:** DELETE

- **Path:** /api/connections/${canvasId}/${connectionId}

- **Source:** web/src/api/canvas-client.ts

#### Item 13

- **Method:** GET

- **Path:** /health

- **Source:** notification/service/tests/test_api_notifications.py

#### Item 14

- **Method:** GET

- **Path:** /api/v1/notifications

- **Source:** notification/service/tests/test_api_notifications.py

#### Item 15

- **Method:** POST

- **Path:** /api/v1/notifications/mark-all-read

- **Source:** notification/service/tests/test_api_notifications.py

#### Item 16

- **Method:** GET

- **Path:** /api/v1/notifications/unread-count

- **Source:** notification/service/tests/test_api_notifications.py

#### Item 17

- **Method:** GET

- **Path:** /health

- **Source:** notification/service/app/main.py

#### Item 18

- **Method:** GET

- **Path:** /unread-count

- **Source:** notification/service/app/api/v1/notifications.py

#### Item 19

- **Method:** POST

- **Path:** /mark-all-read

- **Source:** notification/service/app/api/v1/notifications.py

#### Item 20

- **Method:** PATCH

- **Path:** /{notification_id}/read

- **Source:** notification/service/app/api/v1/notifications.py

#### Item 21

- **Method:** PATCH

- **Path:** /{notification_id}/unread

- **Source:** notification/service/app/api/v1/notifications.py

#### Item 22

- **Method:** GET

- **Path:** /v1/worklist/tasks?task_types=NotARealType

- **Source:** backend/tests/test_worklist_api.py

#### Item 23

- **Method:** POST

- **Path:** /v1/worklist/tasks

- **Source:** backend/tests/test_worklist_api.py

#### Item 24

- **Method:** GET

- **Path:** /v1/worklist/assignee

- **Source:** backend/tests/test_worklist_api.py

#### Item 25

- **Method:** GET

- **Path:** /v1/worklist/assignee?phase=phase-1&step_id=step-1

- **Source:** backend/tests/test_worklist_api.py

#### Item 26

- **Method:** GET

- **Path:** /health

- **Source:** backend/src/app/main.py

#### Item 27

- **Method:** POST

- **Path:** /upload

- **Source:** backend/src/app/api/v1/artifacts.py

#### Item 28

- **Method:** GET

- **Path:** /presigned-url

- **Source:** backend/src/app/api/v1/artifacts.py

#### Item 29

- **Method:** GET

- **Path:** /events

- **Source:** backend/src/app/api/v1/audit.py

#### Item 30

- **Method:** GET

- **Path:** /events/{project_id}

- **Source:** backend/src/app/api/v1/audit.py

#### Item 31

- **Method:** GET

- **Path:** /archived

- **Source:** backend/src/app/api/v1/chat.py

#### Item 32

- **Method:** GET

- **Path:** /archived/{chat_id}

- **Source:** backend/src/app/api/v1/chat.py

#### Item 33

- **Method:** GET

- **Path:** /archived/{chat_id}/history

- **Source:** backend/src/app/api/v1/chat.py

#### Item 34

- **Method:** POST

- **Path:** /{chat_id}/stream

- **Source:** backend/src/app/api/v1/chat.py

#### Item 35

- **Method:** GET

- **Path:** /{chat_id}/history

- **Source:** backend/src/app/api/v1/chat.py

#### Item 36

- **Method:** POST

- **Path:** /{chat_id}/custom

- **Source:** backend/src/app/api/v1/chat.py

#### Item 37

- **Method:** PUT

- **Path:** /rename/{chat_id}

- **Source:** backend/src/app/api/v1/chat.py

#### Item 38

- **Method:** GET

- **Path:** /{chat_session_id}/summary

- **Source:** backend/src/app/api/v1/chat_summary.py

#### Item 39

- **Method:** POST

- **Path:** /request

- **Source:** backend/src/app/api/v1/early_access.py

#### Item 40

- **Method:** GET

- **Path:** /requests

- **Source:** backend/src/app/api/v1/early_access.py

#### Item 41

- **Method:** POST

- **Path:** /favorites

- **Source:** backend/src/app/api/v1/favorites.py

#### Item 42

- **Method:** GET

- **Path:** /favorites

- **Source:** backend/src/app/api/v1/favorites.py

#### Item 43

- **Method:** GET

- **Path:** /tree

- **Source:** backend/src/app/api/v1/files.py

#### Item 44

- **Method:** GET

- **Path:** /content

- **Source:** backend/src/app/api/v1/files.py

#### Item 45

- **Method:** GET

- **Path:** /db

- **Source:** backend/src/app/api/v1/health.py

#### Item 46

- **Method:** GET

- **Path:** /ready

- **Source:** backend/src/app/api/v1/health.py

#### Item 47

- **Method:** GET

- **Path:** /assets

- **Source:** backend/src/app/api/v1/help_support.py

#### Item 48

- **Method:** GET

- **Path:** /assets/preview-url

- **Source:** backend/src/app/api/v1/help_support.py

#### Item 49

- **Method:** GET

- **Path:** /assets/metadata

- **Source:** backend/src/app/api/v1/help_support.py

#### Item 50

- **Method:** GET

- **Path:** /assets/thumbnail

- **Source:** backend/src/app/api/v1/help_support.py

#### Item 51

- **Method:** GET

- **Path:** /assets/stream

- **Source:** backend/src/app/api/v1/help_support.py

#### Item 52

- **Method:** GET

- **Path:** /ih-models

- **Source:** backend/src/app/api/v1/ih_models.py

#### Item 53

- **Method:** GET

- **Path:** /agents/{agent_id}

- **Source:** backend/src/app/api/v1/integration_hub.py

#### Item 54

- **Method:** GET

- **Path:** /template

- **Source:** backend/src/app/api/v1/journey.py

#### Item 55

- **Method:** GET

- **Path:** /{journey_id}/draft

- **Source:** backend/src/app/api/v1/journey.py

#### Item 56

- **Method:** PUT

- **Path:** /{journey_id}/draft

- **Source:** backend/src/app/api/v1/journey.py

#### Item 57

- **Method:** POST

- **Path:** /{journey_id}/versions

- **Source:** backend/src/app/api/v1/journey.py

#### Item 58

- **Method:** GET

- **Path:** /{journey_id}/versions

- **Source:** backend/src/app/api/v1/journey.py

#### Item 59

- **Method:** GET

- **Path:** /{journey_id}/versions/{version_id}

- **Source:** backend/src/app/api/v1/journey.py

#### Item 60

- **Method:** POST

- **Path:** /save/template

- **Source:** backend/src/app/api/v1/journey.py

#### Item 61

- **Method:** POST

- **Path:** /draft

- **Source:** backend/src/app/api/v1/journey.py

#### Item 62

- **Method:** DELETE

- **Path:** /template/{template_id}

- **Source:** backend/src/app/api/v1/journey.py

#### Item 63

- **Method:** GET

- **Path:** /get-tools-list

- **Source:** backend/src/app/api/v1/marketplace.py

#### Item 64

- **Method:** GET

- **Path:** /get-marketplace-agents

- **Source:** backend/src/app/api/v1/marketplace.py

#### Item 65

- **Method:** POST

- **Path:** /create

- **Source:** backend/src/app/api/v1/project.py

#### Item 66

- **Method:** PUT

- **Path:** /edit/{project_id}

- **Source:** backend/src/app/api/v1/project.py

#### Item 67

- **Method:** GET

- **Path:** /all

- **Source:** backend/src/app/api/v1/project.py

#### Item 68

- **Method:** GET

- **Path:** /archived

- **Source:** backend/src/app/api/v1/project.py

#### Item 69

- **Method:** GET

- **Path:** /archived/{project_id}

- **Source:** backend/src/app/api/v1/project.py

#### Item 70

- **Method:** POST

- **Path:** /{project_id}/restore

- **Source:** backend/src/app/api/v1/project.py

#### Item 71

- **Method:** GET

- **Path:** /clients

- **Source:** backend/src/app/api/v1/project.py

#### Item 72

- **Method:** GET

- **Path:** /industries

- **Source:** backend/src/app/api/v1/project.py

#### Item 73

- **Method:** GET

- **Path:** /type

- **Source:** backend/src/app/api/v1/project.py

#### Item 74

- **Method:** GET

- **Path:** /team-members

- **Source:** backend/src/app/api/v1/project.py

#### Item 75

- **Method:** GET

- **Path:** /models

- **Source:** backend/src/app/api/v1/project.py

#### Item 76

- **Method:** GET

- **Path:** /agent_selection_policies

- **Source:** backend/src/app/api/v1/project.py

#### Item 77

- **Method:** GET

- **Path:** /roles

- **Source:** backend/src/app/api/v1/project.py

#### Item 78

- **Method:** GET

- **Path:** /keycloak_users

- **Source:** backend/src/app/api/v1/project.py

#### Item 79

- **Method:** GET

- **Path:** /{project_id}/audit-events

- **Source:** backend/src/app/api/v1/project.py

#### Item 80

- **Method:** POST

- **Path:** /context

- **Source:** backend/src/app/api/v1/project_context.py

#### Item 81

- **Method:** GET

- **Path:** /context/all

- **Source:** backend/src/app/api/v1/project_context.py

#### Item 82

- **Method:** GET

- **Path:** /{project_id}/context

- **Source:** backend/src/app/api/v1/project_context.py

#### Item 83

- **Method:** GET

- **Path:** /{project_id}/context/{context_id}

- **Source:** backend/src/app/api/v1/project_context.py

#### Item 84

- **Method:** PUT

- **Path:** /context/edit/{context_id}

- **Source:** backend/src/app/api/v1/project_context.py

#### Item 85

- **Method:** GET

- **Path:** /{step_id}/audit-events

- **Source:** backend/src/app/api/v1/steps.py

#### Item 86

- **Method:** POST

- **Path:** /generate-ppt

- **Source:** backend/src/app/api/v1/tools.py

#### Item 87

- **Method:** POST

- **Path:** /invoke

- **Source:** backend/src/app/api/v1/tools.py

#### Item 88

- **Method:** GET

- **Path:** /visualization/{step_id}

- **Source:** backend/src/app/api/v1/visualization.py

#### Item 89

- **Method:** GET

- **Path:** /tasks

- **Source:** backend/src/app/api/v1/worklist.py

#### Item 90

- **Method:** POST

- **Path:** /tasks

- **Source:** backend/src/app/api/v1/worklist.py

#### Item 91

- **Method:** GET

- **Path:** /assignee

- **Source:** backend/src/app/api/v1/worklist.py

#### Item 92

- **Method:** GET

- **Path:** /filters

- **Source:** backend/src/app/api/v1/worklist.py

#### Item 93

- **Method:** PATCH

- **Path:** /tasks/{task_id}

- **Source:** backend/src/app/api/v1/worklist.py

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
- KeyDetail
- KeyDetailSchema
- KeycloakAdminError
- LLMAction
- LLMClient
- LayoutModel
- LoginRequest
- MinioClient
- NodeRegistry
- NotFoundError
- Notification
- NotificationAttachment
- NotificationConfig
- NotificationConsumer
- NotificationCreateSchema
- NotificationDetailSchema
- NotificationError
- NotificationKeyDetail
- NotificationListResponseSchema
- NotificationListSchema
- NotificationPublisher
- NotificationService
- Priority
- Project
- ProjectActivityLogErrorBoundary
- ProjectAgentSelectionPolicyDropdownResponse
- ProjectAttachmentCreateInput
- ProjectAttachmentResponse
- ProjectAuditEntry
- ProjectAuditEventsGrouped
- ProjectAuditEventsUsersTest
- ProjectAuditLogResponse
- ProjectAuditUser
- ProjectChatSessionInfo
- ProjectClientDropdownResponse
- ProjectContext
- ProjectContextCreateRequest
- ProjectContextCreateResponse
- ProjectContextEntityResponse
- ProjectContextInput
- ProjectContextResponse
- ProjectContextUpdateResponse
- ProjectCreateRequest
- ProjectCreateResponse
- ProjectDropdownOptionResponse
- ProjectEntityResponse
- ProjectGetRequest
- ProjectIndustryDropdownResponse
- ProjectListByUserResponse
- ProjectModelDropdownResponse
- ProjectResponse
- ProjectRoleDropdownResponse
- ProjectTeamMember
- ProjectTeamMemberDropdownResponse
- ProjectTeamMemberInput
- ProjectUpdateRequest
- ProjectUserDropdownResponse
- ProjectVersion
- PublishError
- RequestContext
- SerializationError
- Settings
- SmokeTest
- SortOrder
- SourceProduct
- StepActivityLogErrorBoundary
- StepHistoryActor
- StepHistoryAppliedFilters
- StepHistoryContentLink
- StepHistoryEvent
- StepHistoryOnBehalfOf
- StepHistoryResponse
- StepHistoryTrace
- StepHistoryUser
- StepModel
- TaskUpdateRequest
- Tenant
- TestCompleteWorklistTask
- TestCreateWorklistTasksBatchPersistence
- TestGetWorklistAssignees
- TestGetWorklistFilters
- TestListWorklistTasksStatusFilter
- TestWorklistFiltersAPI
- TestWorklistFiltersAPIDocumentation
- TestWorklistFiltersErrorHandling
- TestWorklistFiltersResponse
- TokenValidateRequest
- ToolsService
- TreeEntry
- UnauthorizedError
- UnreadCountSchema
- UpdateProjectRequest
- UpdateProjectResponse
- UploadFilesResponse
- User
- UserBase
- UserCreate
- UserInfoResponse
- UserResponse
- UserService
- ValidationError
- Visualization
- VisualizationCreateRequest
- VisualizationListResponse
- VisualizationResponse
- VisualizationService
- WorklistApiTest
- WorklistAssigneeCreateRequest
- WorklistAssigneeResponse
- WorklistBatchCreateRequest
- WorklistFiltersResponse
- WorklistPhaseResponse
- WorklistSortField
- WorklistTask
- WorklistTaskChatResponse
- WorklistTaskListQuery
- WorklistTaskListResponse
- WorklistTaskResponse
- WorklistTaskStatus
- WorklistTaskStatusResponse
- WorklistTaskType
- alembic_version
- alembic_version_notification
- notification_attachments
- notification_key_details
- notifications
- project
- public
- true

### Sql Usage

#### Item 1

- **File:** web/tailwind.config.js

- **Snippet:** import sharedTailwindConfig from './library/tailwind.config.js';

#### Item 2

- **File:** web/tailwind.config.js

- **Snippet:** * Uses the shared design system preset from @reinvention-ai/canvas-core.

#### Item 3

- **File:** web/vite.config.ts

- **Snippet:** import { resolve } from 'path';

#### Item 4

- **File:** web/vite.config.ts

- **Snippet:** import { fileURLToPath } from 'url';

#### Item 5

- **File:** web/vite.config.ts

- **Snippet:** import react from '@vitejs/plugin-react';

#### Item 6

- **File:** web/vite.config.ts

- **Snippet:** import autoprefixer from 'autoprefixer';

#### Item 7

- **File:** web/vite.config.ts

- **Snippet:** import tailwindcss from 'tailwindcss';

#### Item 8

- **File:** web/vite.config.ts

- **Snippet:** import { defineConfig } from 'vitest/config';

#### Item 9

- **File:** web/vite.config.ts

- **Snippet:** // Resolve CSS imports from canvas-core

#### Item 10

- **File:** web/vitest.config.ts

- **Snippet:** import { defineConfig } from 'vitest/config';

#### Item 11

- **File:** web/tests/setup.ts

- **Snippet:** import * as matchers from '@testing-library/jest-dom/matchers';

#### Item 12

- **File:** web/tests/setup.ts

- **Snippet:** import { cleanup } from '@testing-library/react';

#### Item 13

- **File:** web/tests/setup.ts

- **Snippet:** import { afterEach, expect } from 'vitest';

#### Item 14

- **File:** web/tests/stores/useChatSessionRuntimeStore.test.ts

- **Snippet:** import { beforeEach, describe, expect, it } from 'vitest';

#### Item 15

- **File:** web/tests/stores/useChatSessionRuntimeStore.test.ts

- **Snippet:** import { useChatSessionRuntimeStore } from '../../src/stores/useChatSessionRuntimeStore';

#### Item 16

- **File:** web/tests/stores/useTabContentStore.test.ts

- **Snippet:** import { beforeEach, describe, expect, it } from 'vitest';

#### Item 17

- **File:** web/tests/stores/useTabContentStore.test.ts

- **Snippet:** import type { VisualizationApiResponse } from '../../src/api/session-api';

#### Item 18

- **File:** web/tests/stores/useTabContentStore.test.ts

- **Snippet:** import { useTabContentStore } from '../../src/stores/useTabContentStore';

#### Item 19

- **File:** web/tests/stores/useTabUiStore.test.ts

- **Snippet:** import { beforeEach, describe, expect, it } from 'vitest';

#### Item 20

- **File:** web/tests/stores/useTabUiStore.test.ts

- **Snippet:** import { useTabUiStore } from '../../src/stores/useTabUiStore';

#### Item 21

- **File:** web/tests/components/AppShell.concurrent.test.tsx

- **Snippet:** import { fireEvent, render, screen, waitFor } from '@testing-library/react';

#### Item 22

- **File:** web/tests/components/AppShell.concurrent.test.tsx

- **Snippet:** import React from 'react';

#### Item 23

- **File:** web/tests/components/AppShell.concurrent.test.tsx

- **Snippet:** import { MemoryRouter } from 'react-router-dom';

#### Item 24

- **File:** web/tests/components/AppShell.concurrent.test.tsx

- **Snippet:** import { beforeEach, describe, expect, it, vi } from 'vitest';

#### Item 25

- **File:** web/tests/components/AppShell.concurrent.test.tsx

- **Snippet:** import AppShell from '../../src/components/AppShell';

#### Item 26

- **File:** web/tests/components/AppShell.concurrent.test.tsx

- **Snippet:** import { useStrategyFlowStore } from '../../src/stores/strategyFlowStore';

#### Item 27

- **File:** web/tests/components/AppShell.concurrent.test.tsx

- **Snippet:** import { useCanvasRuntimeStore } from '../../src/stores/useCanvasRuntimeStore';

#### Item 28

- **File:** web/tests/components/AppShell.concurrent.test.tsx

- **Snippet:** import { useChatSessionRuntimeStore } from '../../src/stores/useChatSessionRuntimeStore';

#### Item 29

- **File:** web/tests/components/AppShell.concurrent.test.tsx

- **Snippet:** import { useTabContentStore } from '../../src/stores/useTabContentStore';

#### Item 30

- **File:** web/tests/components/AppShell.concurrent.test.tsx

- **Snippet:** import { useTabUiStore } from '../../src/stores/useTabUiStore';

#### Item 31

- **File:** web/tests/components/AppShell.concurrent.test.tsx

- **Snippet:** {(chatProps.messages ?? []).map((m) => m.content).join('|')}

#### Item 32

- **File:** web/tests/components/AppShell.concurrent.test.tsx

- **Snippet:** 'chat-1': buildWorkerState('chat-1', 'message-from-chat-1'),

#### Item 33

- **File:** web/tests/components/AppShell.concurrent.test.tsx

- **Snippet:** 'chat-2': buildWorkerState('chat-2', 'message-from-chat-2'),

#### Item 34

- **File:** web/tests/components/AppShell.concurrent.test.tsx

- **Snippet:** expect(cached[0]?.content).toContain('message-from-chat-1');

#### Item 35

- **File:** web/tests/components/AppShell.concurrent.test.tsx

- **Snippet:** content: 'late-stream-update-chat-1',

#### Item 36

- **File:** web/tests/components/AppShell.concurrent.test.tsx

- **Snippet:** const contents = cached.map((m) => m.content).join('|');

#### Item 37

- **File:** web/tests/components/AppShell.concurrent.test.tsx

- **Snippet:** expect(contents).toContain('late-stream-update-chat-1');

#### Item 38

- **File:** web/tests/components/RightPanel.test.tsx

- **Snippet:** import { fireEvent, render, screen } from '@testing-library/react';

#### Item 39

- **File:** web/tests/components/RightPanel.test.tsx

- **Snippet:** import { MemoryRouter, useLocation } from 'react-router-dom';

#### Item 40

- **File:** web/tests/components/RightPanel.test.tsx

- **Snippet:** import { describe, expect, it } from 'vitest';

#### Item 41

- **File:** web/tests/components/RightPanel.test.tsx

- **Snippet:** } from '../../src/contexts/RightPanelContext';

#### Item 42

- **File:** web/tests/components/RightPanel.test.tsx

- **Snippet:** it('does not update URL when opening step config (no panel query params written)', () => {

#### Item 43

- **File:** web/tests/components/Sidebar.test.tsx

- **Snippet:** import { fireEvent, render, screen } from '@testing-library/react';

#### Item 44

- **File:** web/tests/components/Sidebar.test.tsx

- **Snippet:** import { beforeEach, describe, expect, it, vi } from 'vitest';

#### Item 45

- **File:** web/tests/components/Sidebar.test.tsx

- **Snippet:** import Sidebar from '../../src/components/Sidebar';

#### Item 46

- **File:** web/tests/components/Sidebar.test.tsx

- **Snippet:** it('should remove active state from previous item', () => {

#### Item 47

- **File:** web/tests/components/Sidebar.test.tsx

- **Snippet:** it('should update aria-label when state changes', () => {

#### Item 48

- **File:** web/tests/components/StepProgressEffects.test.tsx

- **Snippet:** import { render } from '@testing-library/react';

#### Item 49

- **File:** web/tests/components/StepProgressEffects.test.tsx

- **Snippet:** import { beforeEach, describe, expect, it } from 'vitest';

#### Item 50

- **File:** web/tests/components/StepProgressEffects.test.tsx

- **Snippet:** import { StepProgressEffects } from '../../src/components/StepProgressEffects';

#### Item 51

- **File:** web/tests/components/StepProgressEffects.test.tsx

- **Snippet:** import { useStepProgressStore } from '../../src/stores/stepProgressStore';

#### Item 52

- **File:** web/tests/components/StepProgressEffects.test.tsx

- **Snippet:** import { useCanvasRuntimeStore } from '../../src/stores/useCanvasRuntimeStore';

#### Item 53

- **File:** web/tests/components/StepProgressEffects.test.tsx

- **Snippet:** it('ignores llm-system-event updates from non-active chat', () => {

#### Item 54

- **File:** web/tests/chat/sanitize.test.ts

- **Snippet:** * from chat message content to prevent Cross-Site Scripting (XSS) attacks.

#### Item 55

- **File:** web/tests/chat/sanitize.test.ts

- **Snippet:** import { describe, expect, it } from 'vitest';

#### Item 56

- **File:** web/tests/chat/sanitize.test.ts

- **Snippet:** import { sanitizeHtml, sanitizeMarkdownContent } from '../../src/chat/utils/sanitize';

#### Item 57

- **File:** web/tests/chat/sanitize.test.ts

- **Snippet:** it('removes javascript: URLs from href attributes', () => {

#### Item 58

- **File:** web/tests/chat/sanitize.test.ts

- **Snippet:** it('removes <script> tags from markdown with embedded HTML', () => {

#### Item 59

- **File:** web/src/App.tsx

- **Snippet:** import React from 'react';

#### Item 60

- **File:** web/src/App.tsx

- **Snippet:** import { useTokenRefresh } from './auth/hooks/useTokenRefresh';

#### Item 61

- **File:** web/src/App.tsx

- **Snippet:** import FloatingVideoPreview from './components/FloatingVideoPreview';

#### Item 62

- **File:** web/src/App.tsx

- **Snippet:** import AppRouter from './router';

#### Item 63

- **File:** web/src/main.tsx

- **Snippet:** import React from 'react';

#### Item 64

- **File:** web/src/main.tsx

- **Snippet:** import ReactDOM from 'react-dom/client';

#### Item 65

- **File:** web/src/main.tsx

- **Snippet:** import App from './App';

#### Item 66

- **File:** web/src/main.tsx

- **Snippet:** import { AuthProvider } from './auth/context/AuthProvider';

#### Item 67

- **File:** web/src/main.tsx

- **Snippet:** import { ProjectsProvider } from './contexts/ProjectsContext';

#### Item 68

- **File:** web/src/main.tsx

- **Snippet:** import { ThemeProvider } from './theme';

#### Item 69

- **File:** web/src/utils/assets.ts

- **Snippet:** *   import { getAssetUrl } from '@/utils/assets';

#### Item 70

- **File:** web/src/utils/assets.ts

- **Snippet:** *   import { img } from '@/utils/assets';

#### Item 71

- **File:** web/src/utils/assets.ts

- **Snippet:** // Remove leading slash from route path

#### Item 72

- **File:** web/src/utils/assistantMessageCopy.ts

- **Snippet:** import type { ChatMessage, StepItem } from '../hooks/useSession';

#### Item 73

- **File:** web/src/utils/assistantMessageCopy.ts

- **Snippet:** import { extractMetadataFromText } from '../llm-form-engine/formMetadataParser';

#### Item 74

- **File:** web/src/utils/assistantMessageCopy.ts

- **Snippet:** return lines.join('\n');

#### Item 75

- **File:** web/src/utils/assistantMessageCopy.ts

- **Snippet:** .join('\n\n');

#### Item 76

- **File:** web/src/utils/assistantMessageCopy.ts

- **Snippet:** return chunks.join('\n\n').trim();

#### Item 77

- **File:** web/src/utils/customMessageUtils.ts

- **Snippet:** * Use this when you don't have access to usePostCustomMessage() (e.g. from a non-React callback).

#### Item 78

- **File:** web/src/utils/deletionWorkflow.ts

- **Snippet:** import { useFavoritesStore } from '../stores/useFavoritesStore';

#### Item 79

- **File:** web/src/utils/deletionWorkflow.ts

- **Snippet:** import { useEntitySyncStore } from '../stores/useEntitySyncStore';

#### Item 80

- **File:** web/src/utils/deletionWorkflow.ts

- **Snippet:** import { useTabContentStore } from '../stores/useTabContentStore';

#### Item 81

- **File:** web/src/utils/deletionWorkflow.ts

- **Snippet:** import { useConversationTitleByChatStore } from '../stores/conversationTitleByChatStore';

#### Item 82

- **File:** web/src/utils/deletionWorkflow.ts

- **Snippet:** * Applies client-side delete side effects in one place so

#### Item 83

- **File:** web/src/utils/deletionWorkflow.ts

- **Snippet:** * project and chat delete can share the same workflow.

#### Item 84

- **File:** web/src/utils/journeyFlow.ts

- **Snippet:** * Use this module to validate journey-flow.json and perform insert, remove, reorder, move.

#### Item 85

- **File:** web/src/utils/journeyFlow.ts

- **Snippet:** } from './journeyFlowTypes';

#### Item 86

- **File:** web/src/utils/journeyFlow.ts

- **Snippet:** } from './journeyFlowTypes';

#### Item 87

- **File:** web/src/utils/journeyFlow.ts

- **Snippet:** } from './journeyFlowCrud';

#### Item 88

- **File:** web/src/utils/journeyFlow.ts

- **Snippet:** export type { DuplicateStepOptions, RemoveStepOptions } from './journeyFlowCrud';

#### Item 89

- **File:** web/src/utils/journeyFlowCrud.ts

- **Snippet:** * Insert at specific location, remove, reorder — each returns a validated document.

#### Item 90

- **File:** web/src/utils/journeyFlowCrud.ts

- **Snippet:** } from './journeyFlowTypes';

#### Item 91

- **File:** web/src/utils/journeyFlowCrud.ts

- **Snippet:** import { validateStrategyFlow } from './journeyFlowTypes';

#### Item 92

- **File:** web/src/utils/journeyFlowCrud.ts

- **Snippet:** * Insert a step at a specific location (phaseId + parentStepId + index).

#### Item 93

- **File:** web/src/utils/journeyFlowCrud.ts

- **Snippet:** if (!result.valid) throw new Error(result.errors.map((e) => e.message).join('; '));

#### Item 94

- **File:** web/src/utils/journeyFlowCrud.ts

- **Snippet:** * Insert a phase at a specific index (after the phase at that index).

#### Item 95

- **File:** web/src/utils/journeyFlowCrud.ts

- **Snippet:** * index 0 = insert after first phase; index = phases.length - 1 = insert after last phase.

#### Item 96

- **File:** web/src/utils/journeyFlowCrud.ts

- **Snippet:** // Phase-to-phase edges are built by strategyFlowToDiagramFlow from phases order; doc.edges holds step edges only

#### Item 97

- **File:** web/src/utils/journeyFlowCrud.ts

- **Snippet:** if (!result.valid) throw new Error(result.errors.map((e) => e.message).join('; '));

#### Item 98

- **File:** web/src/utils/journeyFlowCrud.ts

- **Snippet:** if (!result.valid) throw new Error(result.errors.map((e) => e.message).join('; '));

#### Item 99

- **File:** web/src/utils/journeyFlowCrud.ts

- **Snippet:** if (!result.valid) throw new Error(result.errors.map((e) => e.message).join('; '));

#### Item 100

- **File:** web/src/utils/journeyFlowCrud.ts

- **Snippet:** // Apply longer "from" ids first so step-5-a-01 -> step-5 is used before step-5-a -> step-4 (prefix)

#### Item 101

- **File:** web/src/utils/journeyFlowCrud.ts

- **Snippet:** if (!result.valid) throw new Error(result.errors.map((e) => e.message).join('; '));

#### Item 102

- **File:** web/src/utils/journeyFlowCrud.ts

- **Snippet:** if (!result.valid) throw new Error(result.errors.map((e) => e.message).join('; '));

#### Item 103

- **File:** web/src/utils/journeyFlowCrud.ts

- **Snippet:** * For full move with id renumbering (e.g. 11.A.01 -> 12.A), use the move logic from strategyFlowMoveStep if present; here we do a simpler move that keeps the step id and updates pa

#### Item 104

- **File:** web/src/utils/journeyFlowCrud.ts

- **Snippet:** if (!result.valid) throw new Error(result.errors.map((e) => e.message).join('; '));

#### Item 105

- **File:** web/src/utils/journeyFlowCrud.ts

- **Snippet:** * Add a new top-level step at the end of the linear flow and connect it with an edge from the previous last step.

#### Item 106

- **File:** web/src/utils/journeyFlowCrud.ts

- **Snippet:** // Empty canvas: insert first step in first phase

#### Item 107

- **File:** web/src/utils/journeyFlowCrud.ts

- **Snippet:** * Copy a step and insert it as a new top-level step (right after the source if top-level, or right after the step's top-level ancestor if it's a sub-step).

#### Item 108

- **File:** web/src/utils/journeyFlowCrud.ts

- **Snippet:** for (const [from, to] of replacements) {

#### Item 109

- **File:** web/src/utils/journeyFlowFromApi.ts

- **Snippet:** } from './journeyFlowTypes';

#### Item 110

- **File:** web/src/utils/journeyFlowFromApi.ts

- **Snippet:** import { getStepDisplayDescription, getStepDisplayTitle } from './journeyFlowTypes';

#### Item 111

- **File:** web/src/utils/journeyFlowFromApi.ts

- **Snippet:** /** Phase display name on step (from backend streaming_helpers). Used when deriving phases from steps. */

#### Item 112

- **File:** web/src/utils/journeyFlowFromApi.ts

- **Snippet:** /** Phase details on step (phaseName from backend). */

#### Item 113

- **File:** web/src/utils/journeyFlowFromApi.ts

- **Snippet:** /** Phase display name from /drafts API (camelCase). Shown in journey-flow-phase-node__title. */

#### Item 114

- **File:** web/src/utils/journeyFlowFromApi.ts

- **Snippet:** /** Phase display name from /drafts API (snake_case). */

#### Item 115

- **File:** web/src/utils/journeyFlowFromApi.ts

- **Snippet:** /** Phase title from /drafts API (camelCase). */

#### Item 116

- **File:** web/src/utils/journeyFlowFromApi.ts

- **Snippet:** /** Phase title from /drafts API (snake_case). */

#### Item 117

- **File:** web/src/utils/journeyFlowFromApi.ts

- **Snippet:** /** Type guard: response is the list-from-API shape (not the full StrategyFlowDocument) */

#### Item 118

- **File:** web/src/utils/journeyFlowFromApi.ts

- **Snippet:** * Build StrategyFlowDocument from API list response.

#### Item 119

- **File:** web/src/utils/journeyFlowFromApi.ts

- **Snippet:** * Converts step_id → id, derives edges from mapStepId, and fills UI fields (Step No., Step Name, etc.).

#### Item 120

- **File:** web/src/utils/journeyFlowFromApi.ts

- **Snippet:** * Build phases from API when present; otherwise derive from unique step phaseIds

### Event Producers Consumers

#### Item 1

- **File:** vscode-fork/src/canvas/canvas-provider.ts

- **Type:** producer

- **Symbol:** Subject.next

### Architecture Layers

#### Item 1

- **Layer:** Presentation Layer

- **Responsibilities:** UI composition, pages/components, routing/navigation entry points

##### Key Modules

- routes.tsx
- AuthLogoutPage.tsx
- CanvasPage.tsx
- CollectionsPage.tsx
- DashboardPage.tsx
- DropdownDemo.tsx
- EarlyPreviewPage.tsx
- ExampleScreen.tsx
- FavoritesPage.tsx
- HelpSupportPage.tsx
- HomePage.tsx
- IconShowcasePage.tsx

##### Example Files

- web/src/router/routes.tsx
- web/src/pages/AuthLogoutPage.tsx
- web/src/pages/CanvasPage.tsx
- web/src/pages/CollectionsPage.tsx
- web/src/pages/DashboardPage.tsx
- web/src/pages/DropdownDemo.tsx
- web/src/pages/EarlyPreviewPage.tsx
- web/src/pages/ExampleScreen.tsx

#### Item 2

- **Layer:** Application Layer

- **Responsibilities:** Use-case orchestration and service-level coordination

##### Key Modules

- KeycloakAPI.ts
- __init__.py
- conftest.py
- test_api_notifications.py
- config.py
- dependencies.py
- main.py
- security.py
- notifications.py
- kafka_consumer_worker.py
- notification_service.py
- notification.py

##### Example Files

- web/src/auth/services/KeycloakAPI.ts
- notification/service/tests/__init__.py
- notification/service/tests/conftest.py
- notification/service/tests/test_api_notifications.py
- notification/service/app/__init__.py
- notification/service/app/config.py
- notification/service/app/dependencies.py
- notification/service/app/main.py

#### Item 3

- **Layer:** Domain Layer

- **Responsibilities:** Domain models/entities and core business data structures

##### Key Modules

- test_models.py
- models.py
- serializers.py
- __init__.py
- audit.py
- auth.py
- chat.py
- early_access.py
- errors.py
- favorite.py
- files.py
- health.py

##### Example Files

- notification/library/tests/test_models.py
- notification/library/reinvention_notifications/models.py
- notification/library/reinvention_notifications/serializers.py
- backend/src/app/models/__init__.py
- backend/src/app/models/audit.py
- backend/src/app/models/auth.py
- backend/src/app/models/chat.py
- backend/src/app/models/early_access.py

#### Item 4

- **Layer:** Infrastructure Layer

- **Responsibilities:** Guards/interceptors/API clients/environment-facing integration

##### Key Modules

- journeyFlowFromApi.ts
- mockDraftsApiResponse.ts
- canvas-client.ts
- help-assets-api.ts
- notifications-api.ts
- session-api.ts
- test_worklist_api.py
- gitlab_client.py
- minio_client.py
- __init__.py
- auth_api_key.py
- llm_client.py

##### Example Files

- web/src/utils/journeyFlowFromApi.ts
- web/src/data/mockDraftsApiResponse.ts
- web/src/api/canvas-client.ts
- web/src/api/help-assets-api.ts
- web/src/api/notifications-api.ts
- web/src/api/session-api.ts
- backend/tests/test_worklist_api.py
- backend/src/app/utils/gitlab_client.py

#### Item 5

- **Layer:** Shared Layer

- **Responsibilities:** Reusable utilities/shared components/common modules

##### Key Modules

- customMessageUtils.ts
- sessionHelpers.ts
- rightPanelUtils.ts
- authUtils.ts
- test_notification_helper.py
- conversation_helpers.py
- journey_helpers.py
- notification_helper.py
- streaming_helpers.py
- utils.py
- visualization_helpers.py

##### Example Files

- web/src/utils/customMessageUtils.ts
- web/src/hooks/sessionHelpers.ts
- web/src/contexts/rightPanelUtils.ts
- web/src/auth/authUtils.ts
- backend/tests/test_notification_helper.py
- backend/src/app/helpers/conversation_helpers.py
- backend/src/app/helpers/journey_helpers.py
- backend/src/app/helpers/notification_helper.py

### Key Modules

#### Item 1

- **Module:** web/src/api/session-api.ts

- **Role:** api-client

- **Importance Score:** 96

##### Why Important

- Role: api-client
- Imported by 46 module(s)
- Cross-feature or core scope
- Contains HTTP integration

#### Item 2

- **Module:** web/src/utils/journeyFlowTypes.ts

- **Role:** other

- **Importance Score:** 63

##### Why Important

- Role: other
- Imported by 31 module(s)
- Cross-feature or core scope

#### Item 3

- **Module:** web/src/router/routes.tsx

- **Role:** route

- **Importance Score:** 60

##### Why Important

- Role: route
- Imported by 22 module(s)
- Cross-feature or core scope

#### Item 4

- **Module:** web/src/theme/types.ts

- **Role:** other

- **Importance Score:** 55

##### Why Important

- Role: other
- Imported by 27 module(s)
- Cross-feature or core scope

#### Item 5

- **Module:** web/src/components/AppTooltip.tsx

- **Role:** other

- **Importance Score:** 47

##### Why Important

- Role: other
- Imported by 23 module(s)
- Cross-feature or core scope

#### Item 6

- **Module:** web/src/auth/authUtils.ts

- **Role:** utility

- **Importance Score:** 42

##### Why Important

- Role: utility
- Imported by 16 module(s)
- Cross-feature or core scope

#### Item 7

- **Module:** web/src/auth/hooks/useAuth.ts

- **Role:** other

- **Importance Score:** 39

##### Why Important

- Role: other
- Imported by 15 module(s)
- Cross-feature or core scope

#### Item 8

- **Module:** web/src/utils/assets.ts

- **Role:** other

- **Importance Score:** 33

##### Why Important

- Role: other
- Imported by 16 module(s)
- Cross-feature or core scope
- Contains router/navigation logic

#### Item 9

- **Module:** web/src/types/notifications.ts

- **Role:** other

- **Importance Score:** 27

##### Why Important

- Role: other
- Imported by 9 module(s)
- Cross-feature or core scope

#### Item 10

- **Module:** web/tests/stores/useTabContentStore.test.ts

- **Role:** other

- **Importance Score:** 25

##### Why Important

- Role: other
- Imported by 12 module(s)
- Cross-feature or core scope

#### Item 11

- **Module:** web/src/stores/notificationStore.ts

- **Role:** other

- **Importance Score:** 23

##### Why Important

- Role: other
- Imported by 7 module(s)
- Cross-feature or core scope

#### Item 12

- **Module:** web/src/stores/useEntitySyncStore.ts

- **Role:** other

- **Importance Score:** 23

##### Why Important

- Role: other
- Imported by 11 module(s)
- Cross-feature or core scope

#### Item 13

- **Module:** web/src/auth/services/KeycloakAPI.ts

- **Role:** service

- **Importance Score:** 22

##### Why Important

- Role: service
- Imported by 2 module(s)
- Cross-feature or core scope
- Contains HTTP integration

#### Item 14

- **Module:** web/src/stores/canvasSessionStore.ts

- **Role:** other

- **Importance Score:** 19

##### Why Important

- Role: other
- Imported by 9 module(s)
- Cross-feature or core scope

#### Item 15

- **Module:** web/src/stores/stepProgressStore.ts

- **Role:** other

- **Importance Score:** 19

##### Why Important

- Role: other
- Imported by 9 module(s)
- Cross-feature or core scope

### Dependency Hotspots

#### Item 1

- **Hotspot Module:** web/src/api/session-api.ts

- **Why Critical:** API mapping/integration control point

##### Depends On Features

- core

##### Dependent Modules

- web/tests/stores/useTabContentStore.test.ts
- web/src/stores/canvasSessionStore.ts
- web/src/stores/useTabContentStore.ts
- web/src/pages/FavoritesPage.tsx
- web/src/pages/HomePage.tsx
- web/src/pages/JourneyPage.tsx
- web/src/pages/ProjectDetailPage.tsx
- web/src/pages/ProjectsPage.tsx
- web/src/pages/PromptLibrary.tsx
- web/src/mcp/components/McpRenderer.tsx

#### Item 2

- **Hotspot Module:** web/src/utils/journeyFlowTypes.ts

- **Why Critical:** Cross-feature reusable module

##### Depends On Features

- core

##### Dependent Modules

- web/src/utils/journeyFlowCrud.ts
- web/src/utils/journeyFlowFromApi.ts
- web/src/utils/journeyFlowFromSteps.ts
- web/src/utils/journeyFlowToReactFlow.ts
- web/src/stores/strategyFlowStore.ts
- web/src/stores/useCanvasRuntimeStore.ts
- web/src/stores/useTabContentStore.ts
- web/src/stores/useTabMetadataStore.ts
- web/src/llm-form-engine/FormMessagePlugin.tsx
- web/src/hooks/useHierarchicalJourneyFlow.ts

#### Item 3

- **Hotspot Module:** web/src/theme/types.ts

- **Why Critical:** Cross-feature reusable module

##### Depends On Features

- core

##### Dependent Modules

- web/src/theme/mergeTheme.ts
- web/src/theme/themes.ts
- web/src/router/index.tsx
- web/src/llm-form-engine/CTAMetadataRenderer.tsx
- web/src/llm-form-engine/DynamicFormRenderer.tsx
- web/src/llm-form-engine/FormMessagePlugin.tsx
- web/src/llm-form-engine/GlobalMetadataSubmit.tsx
- web/src/llm-form-engine/LLMFormContext.tsx
- web/src/llm-form-engine/formMetadataParser.ts
- web/src/llm-form-engine/formValidation.ts

#### Item 4

- **Hotspot Module:** web/src/components/AppTooltip.tsx

- **Why Critical:** Cross-feature reusable module

##### Depends On Features

- core

##### Dependent Modules

- web/src/pages/ProjectDetailPage.tsx
- web/src/pages/ProjectsPage.tsx
- web/src/components/AgentMarketplacePanel.tsx
- web/src/components/AskModeToolbar.tsx
- web/src/components/Canvas.tsx
- web/src/components/ChatPanel.tsx
- web/src/components/FullScreenMarkdownPreview.tsx
- web/src/components/MonacoExplorer.tsx
- web/src/components/StepAgent.tsx
- web/src/components/StepOverview.tsx

#### Item 5

- **Hotspot Module:** web/src/router/routes.tsx

- **Why Critical:** Routing/navigation control point

##### Depends On Features

- core

##### Dependent Modules

- web/src/router/index.tsx
- web/src/pages/AuthLogoutPage.tsx
- web/src/pages/HomePage.tsx
- web/src/pages/JourneyPage.tsx
- web/src/pages/LoginPage.tsx
- web/src/pages/NotFoundPage.tsx
- web/src/pages/ProjectDetailPage.tsx
- web/src/pages/ProjectsPage.tsx
- web/src/pages/PromptLibrary.tsx
- web/src/hooks/sessionRouteParams.ts

#### Item 6

- **Hotspot Module:** web/src/auth/authUtils.ts

- **Why Critical:** Auth/security control point

##### Depends On Features

- core

##### Dependent Modules

- web/src/stores/notificationStore.ts
- web/src/mcp/components/McpRenderer.tsx
- web/src/llm-form-engine/DynamicFormRenderer.tsx
- web/src/hooks/sessionUpload.ts
- web/src/hooks/useNotificationRealtime.ts
- web/src/hooks/useSSE.ts
- web/src/components/ChatPanel.tsx
- web/src/components/TeamMembersManager.tsx
- web/src/components/dashboard/MarketplaceDashboard.tsx
- web/src/auth/hooks/useTokenRefresh.ts

#### Item 7

- **Hotspot Module:** web/src/utils/assets.ts

- **Why Critical:** Cross-feature reusable module

##### Depends On Features

- core

##### Dependent Modules

- web/src/pages/EarlyPreviewPage.tsx
- web/src/pages/HomePage.tsx
- web/src/pages/LoginPage.tsx
- web/src/components/BackgroundGradient.tsx
- web/src/components/Header.tsx
- web/src/components/Sidebar.tsx
- web/src/components/UserMenu.tsx
- web/src/components/journey-flow/FinishNode.tsx
- web/src/components/journey-flow/HierarchicalJourneyFlowMode.tsx
- web/src/components/journey-flow/HierarchicalJourneyFlowView.tsx

#### Item 8

- **Hotspot Module:** web/src/auth/hooks/useAuth.ts

- **Why Critical:** Auth/security control point

##### Depends On Features

- core

##### Dependent Modules

- web/src/pages/LoginPage.tsx
- web/src/pages/ProjectDetailPage.tsx
- web/src/contexts/ProjectsContext.tsx
- web/src/components/AppShell.tsx
- web/src/components/Layout.tsx
- web/src/components/Sidebar.tsx
- web/src/components/TeamMembersManager.tsx
- web/src/components/UserMenu.tsx
- web/src/components/Worklist.tsx
- web/src/components/step-configuration/assign-members/useAssignMembersData.ts

#### Item 9

- **Hotspot Module:** web/tests/stores/useTabContentStore.test.ts

- **Why Critical:** Cross-feature reusable module

##### Depends On Features

- core

##### Dependent Modules

- web/tests/stores/useTabContentStore.test.ts
- web/tests/components/AppShell.concurrent.test.tsx
- web/src/utils/deletionWorkflow.ts
- web/src/stores/useTabMetadataStore.ts
- web/src/hooks/sessionInitResume.ts
- web/src/hooks/sessionStreaming.ts
- web/src/hooks/useSession.ts
- web/src/components/AppShell.tsx
- web/src/components/Header.tsx
- web/src/components/Sidebar.tsx

#### Item 10

- **Hotspot Module:** web/src/stores/useEntitySyncStore.ts

- **Why Critical:** Cross-feature reusable module

##### Depends On Features

- core

##### Dependent Modules

- web/src/utils/deletionWorkflow.ts
- web/src/pages/FavoritesPage.tsx
- web/src/pages/ProjectDetailPage.tsx
- web/src/pages/ProjectsPage.tsx
- web/src/hooks/useProjectRestore.ts
- web/src/components/AppShell.tsx
- web/src/components/ChatPanel.tsx
- web/src/components/Sidebar.tsx
- web/src/components/WorklistView.tsx
- web/src/components/project-configuration/ProjectConfigurationTabs.tsx

#### Item 11

- **Hotspot Module:** web/src/types/notifications.ts

- **Why Critical:** Cross-feature reusable module

##### Depends On Features

- core

##### Dependent Modules

- web/src/stores/notificationStore.ts
- web/src/mocks/notificationFixtures.ts
- web/src/hooks/useNotificationRealtime.ts
- web/src/components/NotificationCenter/NotificationCenter.tsx
- web/src/components/NotificationCenter/NotificationDetail.tsx
- web/src/components/NotificationCenter/NotificationItem.tsx
- web/src/components/NotificationCenter/NotificationSortDropdown.tsx
- web/src/api/notifications-api.ts
- notification/service/app/api/v1/router.py

#### Item 12

- **Hotspot Module:** web/src/stores/canvasSessionStore.ts

- **Why Critical:** Cross-feature reusable module

##### Depends On Features

- core

##### Dependent Modules

- web/src/hooks/sessionInitResume.ts
- web/src/hooks/useSession.ts
- web/src/components/AppShell.tsx
- web/src/components/Header.tsx
- web/src/components/project-configuration/ProjectActivityLog.tsx
- web/src/components/project-configuration/ProjectConfigurationTabs.tsx
- web/src/components/project-configuration/ProjectDetailsDataView.tsx
- web/src/components/journey-flow/HierarchicalJourneyFlowView.tsx
- web/src/api/session-api.ts

### Architectural Patterns

#### Item 1

- **Pattern:** feature-based structure

- **Detected:** No

##### Evidence

_No entries found._

- **Confidence:** low

#### Item 2

- **Pattern:** service layer pattern

- **Detected:** Yes

##### Evidence

- web/src/auth/services/KeycloakAPI.ts
- notification/service/tests/__init__.py
- notification/service/tests/conftest.py
- notification/service/tests/test_api_notifications.py
- notification/service/app/__init__.py
- notification/service/app/config.py
- notification/service/app/dependencies.py
- notification/service/app/main.py

- **Confidence:** high

#### Item 3

- **Pattern:** guard/interceptor usage

- **Detected:** Yes

##### Evidence

- backend/src/app/middleware/__init__.py

- **Confidence:** high

#### Item 4

- **Pattern:** API abstraction layer

- **Detected:** Yes

##### Evidence

- web/src/utils/journeyFlowFromApi.ts
- web/src/data/mockDraftsApiResponse.ts
- web/src/auth/services/KeycloakAPI.ts
- web/src/api/canvas-client.ts
- web/src/api/help-assets-api.ts
- web/src/api/notifications-api.ts
- web/src/api/session-api.ts
- backend/tests/test_worklist_api.py

- **Confidence:** high

#### Item 5

- **Pattern:** mock-data pattern

- **Detected:** Yes

##### Evidence

- web/tests/components/AppShell.concurrent.test.tsx
- web/tests/components/Sidebar.test.tsx
- web/src/main.tsx
- web/src/vite-env.d.ts
- web/src/utils/journeyFlowTypes.ts
- web/src/utils/publishedCodeMockData.ts
- web/src/mocks/marketplaceFixtures.ts
- web/src/mocks/notificationFixtures.ts

- **Confidence:** high

#### Item 6

- **Pattern:** shared component reuse

- **Detected:** Yes

##### Evidence

- web/src/components/Layout.tsx (feature-local reusable)

- **Confidence:** medium

#### Item 7

- **Pattern:** routing-driven navigation

- **Detected:** Yes

##### Evidence

- web/src/utils/assets.ts
- web/src/router/index.tsx
- web/src/router/routes.tsx
- web/src/router/types.ts
- web/src/pages/AuthLogoutPage.tsx
- web/src/pages/HomePage.tsx
- web/src/pages/ProjectDetailPage.tsx
- web/src/pages/ProjectsPage.tsx

- **Confidence:** high

### Mock Vs Api Assessment

- **Classification:** hybrid

#### Mock Data Signals

- notification/service/tests/conftest.py
- notification/service/tests/test_api_notifications.py

#### Real Api Signals

- web/src/auth/services/KeycloakAPI.ts

### Code Quality Observations

#### Item 1

- **Issue:** possible scaffold indicators

- **Evidence:** web/tests/components/RightPanel.test.tsx (stub/empty implementation detected)

- **Confidence:** low

#### Item 2

- **Issue:** possible scaffold indicators

- **Evidence:** web/src/utils/journeyFlowFromSteps.ts (stub/empty implementation detected)

- **Confidence:** low

#### Item 3

- **Issue:** possible scaffold indicators

- **Evidence:** web/src/utils/journeyFlowTypesV3.ts (stub/empty implementation detected)

- **Confidence:** low

#### Item 4

- **Issue:** possible scaffold indicators

- **Evidence:** web/src/utils/sessionStorage.ts (stub/empty implementation detected)

- **Confidence:** low

#### Item 5

- **Issue:** possible scaffold indicators

- **Evidence:** web/src/utils/validation.ts (stub/empty implementation detected)

- **Confidence:** low

#### Item 6

- **Issue:** possible scaffold indicators

- **Evidence:** web/src/stores/conversationTitleByChatStore.ts (stub/empty implementation detected)

- **Confidence:** low

#### Item 7

- **Issue:** possible scaffold indicators

- **Evidence:** web/src/stores/useTabContentStore.ts (stub/empty implementation detected)

- **Confidence:** low

#### Item 8

- **Issue:** possible scaffold indicators

- **Evidence:** web/src/pages/CollectionsPage.tsx (todo/fixme or placeholder text in code/template)

- **Confidence:** low

#### Item 9

- **Issue:** possible scaffold indicators

- **Evidence:** web/src/pages/DropdownDemo.tsx (todo/fixme or placeholder text in code/template)

- **Confidence:** low

#### Item 10

- **Issue:** possible scaffold indicators

- **Evidence:** web/src/pages/EarlyPreviewPage.tsx (todo/fixme or placeholder text in code/template)

- **Confidence:** low

#### Item 11

- **Issue:** possible scaffold indicators

- **Evidence:** web/src/pages/ExampleScreen.tsx (todo/fixme or placeholder text in code/template)

- **Confidence:** low

#### Item 12

- **Issue:** possible scaffold indicators

- **Evidence:** web/src/pages/FavoritesPage.tsx (todo/fixme or placeholder text in code/template)

- **Confidence:** low

#### Item 13

- **Issue:** possible scaffold indicators

- **Evidence:** web/src/pages/HomePage.tsx (todo/fixme or placeholder text in code/template)

- **Confidence:** low

#### Item 14

- **Issue:** placeholder/scaffold component

- **Evidence:** web/src/pages/ProjectDetailPage.tsx (todo/fixme or placeholder text in code/template; stub/empty implementation detected)

- **Confidence:** high

#### Item 15

- **Issue:** possible scaffold indicators

- **Evidence:** web/src/pages/ProjectsPage.tsx (todo/fixme or placeholder text in code/template)

- **Confidence:** low

#### Item 16

- **Issue:** possible scaffold indicators

- **Evidence:** web/src/pages/PromptLibrary.tsx (todo/fixme or placeholder text in code/template)

- **Confidence:** low

#### Item 17

- **Issue:** placeholder/scaffold component

- **Evidence:** web/src/pages/helpSupportData.ts (todo/fixme or placeholder text in code/template; stub/empty implementation detected)

- **Confidence:** high

#### Item 18

- **Issue:** possible scaffold indicators

- **Evidence:** web/src/mocks/marketplaceFixtures.ts (todo/fixme or placeholder text in code/template)

- **Confidence:** low

#### Item 19

- **Issue:** possible scaffold indicators

- **Evidence:** web/src/mcp/schemas/appUiSchema.ts (todo/fixme or placeholder text in code/template)

- **Confidence:** low

#### Item 20

- **Issue:** placeholder/scaffold component

- **Evidence:** web/src/mcp/hooks/useMcpParser.ts (todo/fixme or placeholder text in code/template; stub/empty implementation detected)

- **Confidence:** high

#### Item 21

- **Issue:** duplicate definitions by filename

- **Evidence:** tailwind.config.js appears 2 times

- **Confidence:** medium

#### Item 22

- **Issue:** duplicate definitions by filename

- **Evidence:** vitest.config.ts appears 3 times

- **Confidence:** medium

#### Item 23

- **Issue:** duplicate definitions by filename

- **Evidence:** index.ts appears 7 times

- **Confidence:** medium

#### Item 24

- **Issue:** duplicate definitions by filename

- **Evidence:** types.ts appears 6 times

- **Confidence:** medium

#### Item 25

- **Issue:** duplicate definitions by filename

- **Evidence:** tsup.config.ts appears 2 times

- **Confidence:** medium

#### Item 26

- **Issue:** duplicate definitions by filename

- **Evidence:** __init__.py appears 20 times

- **Confidence:** medium

#### Item 27

- **Issue:** duplicate definitions by filename

- **Evidence:** config.py appears 3 times

- **Confidence:** medium

#### Item 28

- **Issue:** duplicate definitions by filename

- **Evidence:** main.py appears 2 times

- **Confidence:** medium

#### Item 29

- **Issue:** duplicate definitions by filename

- **Evidence:** security.py appears 2 times

- **Confidence:** medium

#### Item 30

- **Issue:** duplicate definitions by filename

- **Evidence:** notifications.py appears 2 times

- **Confidence:** medium

#### Item 31

- **Issue:** duplicate definitions by filename

- **Evidence:** notification.py appears 2 times

- **Confidence:** medium

#### Item 32

- **Issue:** duplicate definitions by filename

- **Evidence:** init_db.py appears 2 times

- **Confidence:** medium

#### Item 33

- **Issue:** duplicate definitions by filename

- **Evidence:** env.py appears 2 times

- **Confidence:** medium

#### Item 34

- **Issue:** duplicate definitions by filename

- **Evidence:** router.py appears 2 times

- **Confidence:** medium

#### Item 35

- **Issue:** duplicate definitions by filename

- **Evidence:** exceptions.py appears 2 times

- **Confidence:** medium

#### Item 36

- **Issue:** duplicate definitions by filename

- **Evidence:** models.py appears 2 times

- **Confidence:** medium

#### Item 37

- **Issue:** duplicate definitions by filename

- **Evidence:** audit.py appears 2 times

- **Confidence:** medium

#### Item 38

- **Issue:** duplicate definitions by filename

- **Evidence:** chat.py appears 2 times

- **Confidence:** medium

#### Item 39

- **Issue:** duplicate definitions by filename

- **Evidence:** early_access.py appears 2 times

- **Confidence:** medium

#### Item 40

- **Issue:** duplicate definitions by filename

- **Evidence:** files.py appears 2 times

- **Confidence:** medium

#### Item 41

- **Issue:** overly generic barrel candidate

- **Evidence:** web/src/theme/index.ts

- **Confidence:** medium

#### Item 42

- **Issue:** overly generic barrel candidate

- **Evidence:** web/src/stores/index.ts

- **Confidence:** medium

#### Item 43

- **Issue:** overly generic barrel candidate

- **Evidence:** web/src/llm-form-engine/index.ts

- **Confidence:** medium

#### Item 44

- **Issue:** overly generic barrel candidate

- **Evidence:** web/src/components/journey-flow/index.ts

- **Confidence:** medium

#### Item 45

- **Issue:** overly generic barrel candidate

- **Evidence:** web/src/components/NotificationCenter/index.ts

- **Confidence:** medium

#### Item 46

- **Issue:** overly generic barrel candidate

- **Evidence:** web/library/index.ts

- **Confidence:** medium

#### Item 47

- **Issue:** overly generic barrel candidate

- **Evidence:** vscode-fork/src/index.ts

- **Confidence:** medium

### Missing Or Weak Areas

#### Item 1

- **Issue:** Shared component reuse only partially detected

- **Why It Matters:** Feature-local reuse is good, but cross-feature reuse reveals stronger design-system maturity.

- **Confidence:** medium

- **Suggested Next Refinement:** Resolve re-exports/barrel imports to better detect cross-feature UI reuse.

#### Item 2

- **Issue:** Scaffold detection remains heuristic for some files

- **Why It Matters:** False positives can mislead architectural quality assessments.

- **Confidence:** low

- **Suggested Next Refinement:** Add template AST checks for minimal/no-op UI implementations before flagging.

### Confidence Notes

- **Overall:** high

#### Evidence Coverage

- **Files Analyzed:** 486

- **Key Modules:** 15

- **Hotspots:** 12

- **Api Signals:** 93

#### Caveats

_No entries found._

### Service Http Summary

#### Item 1

- **Service File:** web/src/auth/services/KeycloakAPI.ts

- **Uses Http Client:** Yes

- **Likely Purpose:** authentication and access

- **Url Path Evidence Found:** No

##### Endpoint Examples

_No entries found._

- **Confidence:** medium

### Notable Snippets

_No entries found._

### Llm Module Annotations

#### Item 1

- **Module:** web/src/api/session-api.ts

- **Business Purpose:** Provides HTTP client methods for communicating with backend chat session endpoints to create, retrieve, and manage user conversation sessions.

#### Item 2

- **Module:** web/src/utils/journeyFlowTypes.ts

- **Business Purpose:** Defines TypeScript type definitions and interfaces for journey flow data structures used across the application.

#### Item 3

- **Module:** web/src/router/routes.tsx

- **Business Purpose:** Configures application routing and navigation paths, mapping URLs to their corresponding page components and layouts.

#### Item 4

- **Module:** web/src/theme/types.ts

- **Business Purpose:** Defines TypeScript types and interfaces for theming configuration, including color schemes, typography, and UI styling properties.

#### Item 5

- **Module:** web/src/components/AppTooltip.tsx

- **Business Purpose:** Provides a reusable tooltip UI component for displaying contextual help text and information across the application interface.

#### Item 6

- **Module:** web/src/auth/authUtils.ts

- **Business Purpose:** Supplies utility functions for authentication operations such as token validation, user verification, and permission checking.

#### Item 7

- **Module:** web/src/auth/hooks/useAuth.ts

- **Business Purpose:** Exposes a React hook that provides access to current authentication state and user identity information throughout the application.

#### Item 8

- **Module:** web/src/utils/assets.ts

- **Business Purpose:** Manages asset file paths and resource references for images, icons, and other static media used in the UI.

#### Item 9

- **Module:** web/src/types/notifications.ts

- **Business Purpose:** Defines TypeScript types and interfaces for notification objects, including alerts, messages, and system notifications.

#### Item 10

- **Module:** web/tests/stores/useTabContentStore.test.ts

- **Business Purpose:** Contains unit tests validating the behavior and state management of the tab content store functionality.

#### Item 11

- **Module:** web/src/stores/notificationStore.ts

- **Business Purpose:** Manages centralized state for application notifications, enabling display and dismissal of user alerts and messages.

#### Item 12

- **Module:** web/src/stores/useEntitySyncStore.ts

- **Business Purpose:** Maintains synchronized state for entities across the application, ensuring data consistency between client and server.

### Llm Route Annotations

#### Item 1

- **Route:** POST /api/chat/sessions

- **Purpose:** Start a new chat conversation session for the user.

#### Item 2

- **Route:** GET /api/canvas?page=${page}&page_size=${pageSize}

- **Purpose:** Retrieve a paginated list of the user's canvas projects.

#### Item 3

- **Route:** POST /api/canvas

- **Purpose:** Create a new blank canvas project.

#### Item 4

- **Route:** GET /api/canvas/${id}

- **Purpose:** Retrieve the details and contents of a specific canvas project.

#### Item 5

- **Route:** PUT /api/canvas/${id}

- **Purpose:** Update the properties of an existing canvas project.

#### Item 6

- **Route:** DELETE /api/canvas/${id}

- **Purpose:** Delete a canvas project and all its associated data.

#### Item 7

- **Route:** POST /api/canvas/${id}/duplicate

- **Purpose:** Create a copy of an existing canvas project with all its contents.

#### Item 8

- **Route:** POST /api/nodes/${canvasId}

- **Purpose:** Add a new node (element) to a canvas project.

#### Item 9

- **Route:** PUT /api/nodes/${canvasId}/${nodeId}

- **Purpose:** Update the properties or position of a node within a canvas.

#### Item 10

- **Route:** DELETE /api/nodes/${canvasId}/${nodeId}

- **Purpose:** Remove a node from a canvas project.

#### Item 11

- **Route:** POST /api/connections/${canvasId}

- **Purpose:** Create a connection or link between two nodes in a canvas.

#### Item 12

- **Route:** DELETE /api/connections/${canvasId}/${connectionId}

- **Purpose:** Remove a connection between nodes in a canvas.

#### Item 13

- **Route:** GET /health

- **Purpose:** Check if the notification service is running and healthy.

#### Item 14

- **Route:** GET /api/v1/notifications

- **Purpose:** Retrieve the user's list of notifications.

#### Item 15

- **Route:** POST /api/v1/notifications/mark-all-read

- **Purpose:** Mark all of the user's notifications as read.

#### Item 16

- **Route:** GET /api/v1/notifications/unread-count

- **Purpose:** Get the count of unread notifications for the user.

#### Item 17

- **Route:** GET /unread-count

- **Purpose:** Get the count of unread notifications for the user.

#### Item 18

- **Route:** POST /mark-all-read

- **Purpose:** Mark all of the user's notifications as read.

#### Item 19

- **Route:** PATCH /{notification_id}/read

- **Purpose:** Mark a specific notification as read.

#### Item 20

- **Route:** PATCH /{notification_id}/unread

- **Purpose:** Mark a specific notification as unread.

### Llm Entity Relationships

#### Item 1

- **From:** Project

- **To:** ChatSession

- **Relationship:** has-many

#### Item 2

- **From:** Project

- **To:** ProjectTeamMember

- **Relationship:** has-many

#### Item 3

- **From:** Project

- **To:** Journey

- **Relationship:** has-many

#### Item 4

- **From:** Project

- **To:** ProjectContext

- **Relationship:** has-many

### Llm Code Quality Insights

#### Item 1

- **Area:** Incomplete Scaffold Implementation

- **Observation:** Multiple utility and store files contain stub/empty implementations (journeyFlowFromSteps.ts, journeyFlowTypesV3.ts, sessionStorage.ts, validation.ts, useTabContentStore.ts, conversationTitleByChatStore.ts). These represent incomplete features blocking dependent modules and creating false architectural completeness.

- **Severity:** high

- **Business Impact:** Blocks feature delivery, creates runtime failures when these utilities are invoked, increases debugging time, and prevents accurate capacity planning for feature completion.

#### Item 2

- **Area:** Weak Shared Layer Abstraction

- **Observation:** Shared component reuse is only partially detected with feature-local reusable components (Layout.tsx). The Shared Layer lacks clear contracts and centralized component registry, leading to potential duplication across the 486 files and inconsistent component patterns.

- **Severity:** high

- **Business Impact:** Increases maintenance burden, creates inconsistent UX across features, makes design system updates difficult, and reduces code reusability efficiency across 93 APIs.

#### Item 3

- **Area:** Mock Data Pattern Proliferation

- **Observation:** Mock-data patterns are scattered across test files (AppShell.concurrent.test.tsx, Sidebar.test.tsx, main.tsx) without centralized mock factory or fixture management. This indicates test data is not standardized across the codebase.

- **Severity:** medium

- **Business Impact:** Test maintenance becomes expensive, mock data diverges from actual API contracts, increases false positives in testing, and makes onboarding new developers harder.

#### Item 4

- **Area:** API Abstraction Layer Fragmentation

- **Observation:** API abstraction is implemented inconsistently across multiple locations (KeycloakAPI.ts, journeyFlowFromApi.ts, mockDraftsApiResponse.ts). No unified API client pattern or centralized request/response handling detected across 93 APIs.

- **Severity:** high

- **Business Impact:** Difficult to implement cross-cutting concerns (auth, logging, error handling, rate limiting), increases API integration bugs, and makes API contract changes expensive to propagate.

### Decorator Patterns

_No entries found._

## Runtime Inference

### Technical Sequence Flows

#### Item 1

- **Name:** Login flow

- **Flow Type:** form-submit

- **Trigger:** User submits login form

- **Entry Point:** AuthLogoutPage.tsx (entry inferred from component/service usage, not directly confirmed from route config)

- **Route Confirmed:** No

- **Component Confirmed:** Yes

##### Service Methods Confirmed

_No entries found._

##### Service Path

_No entries found._

##### Integration Path

- service interaction not confirmed from static evidence

##### Result

- auth state updated
- token stored
- navigate to home or dashboard

- **Confidence:** low

##### Evidence

- component: web/src/pages/AuthLogoutPage.tsx
- submit handlers: handleBackToLogin

##### Steps

- 1. User navigates to AuthLogoutPage.tsx (entry inferred from component/service usage, not directly confirmed from route config)
- 4. User action triggers: handleBackToLogin

#### Item 2

- **Name:** Notifications flow

- **Flow Type:** page-load

- **Trigger:** Component loads or user marks notification as read

- **Entry Point:** NotificationCenter.tsx (entry inferred from component/service usage, not directly confirmed from route config)

- **Route Confirmed:** No

- **Component Confirmed:** Yes

##### Service Methods Confirmed

_No entries found._

##### Service Path

_No entries found._

##### Integration Path

- service interaction not confirmed from static evidence

##### Result

- notifications fetched on init
- read status updated via service call

- **Confidence:** low

##### Evidence

- component: web/src/components/NotificationCenter/NotificationCenter.tsx
- ngOnInit calls: effect.return (), effect.closePanel(), effect.return (), effect.trim()

##### Steps

- 1. User navigates to NotificationCenter.tsx (entry inferred from component/service usage, not directly confirmed from route config)
- 2. ngOnInit: effect.return (), effect.closePanel(), effect.return (), effect.trim()

#### Item 3

- **Name:** Search flow

- **Flow Type:** navigation-search

- **Trigger:** User types query and triggers search

- **Entry Point:** MonacoExplorer.tsx (entry inferred from component/service usage, not directly confirmed from route config)

- **Route Confirmed:** No

- **Component Confirmed:** Yes

##### Service Methods Confirmed

_No entries found._

##### Service Path

_No entries found._

##### Integration Path

- service interaction not confirmed from static evidence

##### Result

- service called with query params
- results list rendered

- **Confidence:** low

##### Evidence

- component: web/src/components/MonacoExplorer.tsx

##### Steps

- 1. User navigates to MonacoExplorer.tsx (entry inferred from component/service usage, not directly confirmed from route config)

#### Item 4

- **Name:** Detail View flow

- **Flow Type:** page-load

- **Trigger:** User navigates to resource detail page

- **Entry Point:** AuthLogoutPage.tsx (entry inferred from component/service usage, not directly confirmed from route config)

- **Route Confirmed:** No

- **Component Confirmed:** Yes

##### Service Methods Confirmed

_No entries found._

##### Service Path

_No entries found._

##### Integration Path

- service interaction not confirmed from static evidence

##### Result

- resource loaded by route param ID on init
- data rendered in view

- **Confidence:** low

##### Evidence

- component: web/src/pages/AuthLogoutPage.tsx
- submit handlers: handleBackToLogin

##### Steps

- 1. User navigates to AuthLogoutPage.tsx (entry inferred from component/service usage, not directly confirmed from route config)
- 4. User action triggers: handleBackToLogin

#### Item 5

- **Name:** Moderation / Review flow

- **Flow Type:** review-moderation

- **Trigger:** Moderator reviews or actions a report or content item

- **Entry Point:** EarlyPreviewPage.tsx (entry inferred from component/service usage, not directly confirmed from route config)

- **Route Confirmed:** No

- **Component Confirmed:** Yes

##### Service Methods Confirmed

_No entries found._

##### Service Path

_No entries found._

##### Integration Path

- service interaction not confirmed from static evidence

##### Result

- status updated via service
- UI reflects new moderation state

- **Confidence:** low

##### Evidence

- component: web/src/pages/EarlyPreviewPage.tsx
- submit handlers: submitEarlyPreviewRequest, handleSubmit

##### Steps

- 1. User navigates to EarlyPreviewPage.tsx (entry inferred from component/service usage, not directly confirmed from route config)
- 4. User action triggers: submitEarlyPreviewRequest, handleSubmit

#### Item 6

- **Name:** List / Feed flow

- **Flow Type:** page-load

- **Trigger:** User navigates to list or feed page

- **Entry Point:** DashboardPage.tsx (entry inferred from component/service usage, not directly confirmed from route config)

- **Route Confirmed:** No

- **Component Confirmed:** Yes

##### Service Methods Confirmed

_No entries found._

##### Service Path

_No entries found._

##### Integration Path

- service interaction not confirmed from static evidence

##### Result

- service.getAll() or equivalent called on ngOnInit
- items rendered in template

- **Confidence:** low

##### Evidence

- component: web/src/pages/DashboardPage.tsx

##### Steps

- 1. User navigates to DashboardPage.tsx (entry inferred from component/service usage, not directly confirmed from route config)

#### Item 7

- **Name:** Flow from backend/src/app/helpers/streaming_event_handlers.py

- **Flow Type:** backend-chain

- **Trigger:** HTTP request received at controller/handler

- **Entry Point:** backend/src/app/helpers/streaming_event_handlers.py

- **Route Confirmed:** No

- **Component Confirmed:** No

##### Service Methods Confirmed

_No entries found._

##### Service Path

- app.helpers.journey_helpers
- app.helpers.streaming_helpers
- app.helpers.tool_response_handlers

##### Integration Path

_No entries found._

##### Result

- response returned to client

- **Confidence:** medium

##### Evidence

- imports: json, logging, uuid, re, os, typing, urllib.parse, app.helpers.journey_helpers

##### Steps

- backend/src/app/helpers/streaming_event_handlers.py
- app.helpers.journey_helpers
- app.helpers.streaming_helpers
- app.helpers.tool_response_handlers

### State Transitions

#### Item 1

- **State:** idle

- **Transition:** Status assigned in web/src/hooks/sessionTypes.ts

- **Source:** web/src/hooks/sessionTypes.ts

#### Item 2

- **State:** pkce_state

- **Transition:** STATE assigned in web/src/auth/authUtils.ts

- **Source:** web/src/auth/authUtils.ts

#### Item 3

- **State:** loading

- **Transition:** Status assigned in web/src/auth/types.ts

- **Source:** web/src/auth/types.ts

#### Item 4

- **State:** unauthenticated

- **Transition:** status assigned in web/src/auth/context/AuthProvider.tsx

- **Source:** web/src/auth/context/AuthProvider.tsx

#### Item 5

- **State:** authenticated

- **Transition:** status assigned in web/src/auth/context/AuthProvider.tsx

- **Source:** web/src/auth/context/AuthProvider.tsx

#### Item 6

- **State:** error

- **Transition:** status assigned in web/src/auth/context/AuthProvider.tsx

- **Source:** web/src/auth/context/AuthProvider.tsx

#### Item 7

- **State:** paused

- **Transition:** status assigned in web/src/data/mockDraftsApiResponse.ts

- **Source:** web/src/data/mockDraftsApiResponse.ts

#### Item 8

- **State:** draft

- **Transition:** Status assigned in web/src/components/journey-flow/JourneyFlowDiagramReactFlowView.tsx

- **Source:** web/src/components/journey-flow/JourneyFlowDiagramReactFlowView.tsx

#### Item 9

- **State:** ACTIVE

- **Transition:** status assigned in web/src/utils/journeyFlowTypesV2.ts

- **Source:** web/src/utils/journeyFlowTypesV2.ts

#### Item 10

- **State:** pending

- **Transition:** Status assigned in web/src/mocks/notificationFixtures.ts

- **Source:** web/src/mocks/notificationFixtures.ts

#### Item 11

- **State:** ready

- **Transition:** status assigned in web/tests/components/AppShell.concurrent.test.tsx

- **Source:** web/tests/components/AppShell.concurrent.test.tsx

#### Item 12

- **State:** read

- **Transition:** Status assigned in web/src/types/notifications.ts

- **Source:** web/src/types/notifications.ts

#### Item 13

- **State:** unread

- **Transition:** status assigned in web/src/stores/notificationStore.ts

- **Source:** web/src/stores/notificationStore.ts

#### Item 14

- **State:** pending

- **Transition:** Status assigned in web/src/mocks/notificationFixtures.ts

- **Source:** web/src/mocks/notificationFixtures.ts

#### Item 15

- **State:** completed

- **Transition:** Status assigned in web/src/mocks/notificationFixtures.ts

- **Source:** web/src/mocks/notificationFixtures.ts

#### Item 16

- **State:** Success

- **Transition:** Status assigned in web/src/components/StepExecutionHistory.tsx

- **Source:** web/src/components/StepExecutionHistory.tsx

#### Item 17

- **State:** loading

- **Transition:** Status assigned in web/src/auth/types.ts

- **Source:** web/src/auth/types.ts

#### Item 18

- **State:** error

- **Transition:** status assigned in web/src/auth/context/AuthProvider.tsx

- **Source:** web/src/auth/context/AuthProvider.tsx

#### Item 19

- **State:** completed

- **Transition:** Status assigned in web/src/mocks/notificationFixtures.ts

- **Source:** web/src/mocks/notificationFixtures.ts

#### Item 20

- **State:** execution_completed

- **Transition:** status assigned in backend/src/app/helpers/streaming_event_handlers.py

- **Source:** backend/src/app/helpers/streaming_event_handlers.py

### End To End Transaction Paths

#### Item 1

- **Name:** Flow from backend/src/app/helpers/streaming_event_handlers.py

##### Chain

- backend/src/app/helpers/streaming_event_handlers.py
- app.helpers.journey_helpers
- app.helpers.streaming_helpers
- app.helpers.tool_response_handlers

- **Confidence:** medium

### Workflow State Transitions

#### Item 1

- **Workflow:** Authentication

##### States

- idle
- pkce_state
- loading
- unauthenticated
- authenticated
- error

##### Transitions

###### Item 1

- **From:** previous state

- **To:** idle

- **Trigger:** Status assigned in web/src/hooks/sessionTypes.ts

- **Source:** web/src/hooks/sessionTypes.ts

###### Item 2

- **From:** previous state

- **To:** pkce_state

- **Trigger:** STATE assigned in web/src/auth/authUtils.ts

- **Source:** web/src/auth/authUtils.ts

###### Item 3

- **From:** previous state

- **To:** loading

- **Trigger:** Status assigned in web/src/auth/types.ts

- **Source:** web/src/auth/types.ts

###### Item 4

- **From:** previous state

- **To:** unauthenticated

- **Trigger:** status assigned in web/src/auth/context/AuthProvider.tsx

- **Source:** web/src/auth/context/AuthProvider.tsx

###### Item 5

- **From:** previous state

- **To:** authenticated

- **Trigger:** status assigned in web/src/auth/context/AuthProvider.tsx

- **Source:** web/src/auth/context/AuthProvider.tsx

###### Item 6

- **From:** previous state

- **To:** error

- **Trigger:** status assigned in web/src/auth/context/AuthProvider.tsx

- **Source:** web/src/auth/context/AuthProvider.tsx

#### Item 2

- **Workflow:** Content Lifecycle

##### States

- paused
- draft

##### Transitions

###### Item 1

- **From:** previous state

- **To:** paused

- **Trigger:** status assigned in web/src/data/mockDraftsApiResponse.ts

- **Source:** web/src/data/mockDraftsApiResponse.ts

###### Item 2

- **From:** previous state

- **To:** draft

- **Trigger:** Status assigned in web/src/components/journey-flow/JourneyFlowDiagramReactFlowView.tsx

- **Source:** web/src/components/journey-flow/JourneyFlowDiagramReactFlowView.tsx

#### Item 3

- **Workflow:** CRUD Operations

##### States

- ACTIVE

##### Transitions

###### Item 1

- **From:** previous state

- **To:** ACTIVE

- **Trigger:** status assigned in web/src/utils/journeyFlowTypesV2.ts

- **Source:** web/src/utils/journeyFlowTypesV2.ts

#### Item 4

- **Workflow:** Moderation/Review

##### States

- pending

##### Transitions

###### Item 1

- **From:** previous state

- **To:** pending

- **Trigger:** Status assigned in web/src/mocks/notificationFixtures.ts

- **Source:** web/src/mocks/notificationFixtures.ts

#### Item 5

- **Workflow:** Notification State

##### States

- ready
- read
- unread
- pending
- completed

##### Transitions

###### Item 1

- **From:** previous state

- **To:** ready

- **Trigger:** status assigned in web/tests/components/AppShell.concurrent.test.tsx

- **Source:** web/tests/components/AppShell.concurrent.test.tsx

###### Item 2

- **From:** previous state

- **To:** read

- **Trigger:** Status assigned in web/src/types/notifications.ts

- **Source:** web/src/types/notifications.ts

###### Item 3

- **From:** previous state

- **To:** unread

- **Trigger:** status assigned in web/src/stores/notificationStore.ts

- **Source:** web/src/stores/notificationStore.ts

###### Item 4

- **From:** previous state

- **To:** pending

- **Trigger:** Status assigned in web/src/mocks/notificationFixtures.ts

- **Source:** web/src/mocks/notificationFixtures.ts

###### Item 5

- **From:** previous state

- **To:** completed

- **Trigger:** Status assigned in web/src/mocks/notificationFixtures.ts

- **Source:** web/src/mocks/notificationFixtures.ts

#### Item 6

- **Workflow:** Form/Loading State

##### States

- Success
- loading
- error

##### Transitions

###### Item 1

- **From:** previous state

- **To:** Success

- **Trigger:** Status assigned in web/src/components/StepExecutionHistory.tsx

- **Source:** web/src/components/StepExecutionHistory.tsx

###### Item 2

- **From:** previous state

- **To:** loading

- **Trigger:** Status assigned in web/src/auth/types.ts

- **Source:** web/src/auth/types.ts

###### Item 3

- **From:** previous state

- **To:** error

- **Trigger:** status assigned in web/src/auth/context/AuthProvider.tsx

- **Source:** web/src/auth/context/AuthProvider.tsx

#### Item 7

- **Workflow:** Order/Transaction

##### States

- completed
- execution_completed

##### Transitions

###### Item 1

- **From:** previous state

- **To:** completed

- **Trigger:** Status assigned in web/src/mocks/notificationFixtures.ts

- **Source:** web/src/mocks/notificationFixtures.ts

###### Item 2

- **From:** previous state

- **To:** execution_completed

- **Trigger:** status assigned in backend/src/app/helpers/streaming_event_handlers.py

- **Source:** backend/src/app/helpers/streaming_event_handlers.py

### Cron Batch Jobs

#### Item 1

- **Source:** web/src/hooks/use-websocket.ts

- **Indicator:** Timer/scheduler-based polling or background task

#### Item 2

- **Source:** web/src/hooks/useNotificationRealtime.ts

- **Indicator:** Timer/scheduler-based polling or background task

#### Item 3

- **Source:** vscode-fork/src/canvas/canvas-panel.ts

- **Indicator:** Web Worker detected — offloads work to background thread

### Exception Handling Behavior

#### Item 1

- **Source:** notification/service/app/config.py

- **Pattern:** Python broad exception handler (except: or except Exception:)

- **Surfaced At:** service-layer

- **Impact:** Broad exception caught — may swallow errors. Consider using specific exception types

#### Item 2

- **Source:** notification/service/app/security.py

- **Pattern:** Python specific exception handling

- **Surfaced At:** service-layer

- **Impact:** Specific exception types caught — good error handling practice

#### Item 3

- **Source:** notification/service/app/ws/notifications.py

- **Pattern:** Python specific exception handling

- **Surfaced At:** service-layer

- **Impact:** Specific exception types caught — good error handling practice

#### Item 4

- **Source:** notification/service/app/services/kafka_consumer_worker.py

- **Pattern:** Python broad exception handler (except: or except Exception:)

- **Surfaced At:** service-layer

- **Impact:** Broad exception caught — may swallow errors. Consider using specific exception types

#### Item 5

- **Source:** notification/service/app/db/init_db.py

- **Pattern:** Python broad exception handler (except: or except Exception:)

- **Surfaced At:** service-layer

- **Impact:** Broad exception caught — may swallow errors. Consider using specific exception types

#### Item 6

- **Source:** notification/service/app/db/init_db.py

- **Pattern:** Python specific exception handling

- **Surfaced At:** service-layer

- **Impact:** Specific exception types caught — good error handling practice

#### Item 7

- **Source:** notification/service/app/api/v1/notifications.py

- **Pattern:** Python HTTP error response handling

- **Surfaced At:** service-layer

- **Impact:** Specific HTTP error responses returned to client on error conditions

#### Item 8

- **Source:** notification/service/app/api/v1/notifications.py

- **Pattern:** Python specific exception handling

- **Surfaced At:** service-layer

- **Impact:** Specific exception types caught — good error handling practice

#### Item 9

- **Source:** notification/library/reinvention_notifications/consumer.py

- **Pattern:** Python broad exception handler (except: or except Exception:)

- **Surfaced At:** service-layer

- **Impact:** Broad exception caught — may swallow errors. Consider using specific exception types

#### Item 10

- **Source:** backend/tests/test_worklist_filters.py

- **Pattern:** Python specific exception handling

- **Surfaced At:** service-layer

- **Impact:** Specific exception types caught — good error handling practice

#### Item 11

- **Source:** backend/src/app/utils/file_validation.py

- **Pattern:** Python specific exception handling

- **Surfaced At:** service-layer

- **Impact:** Specific exception types caught — good error handling practice

#### Item 12

- **Source:** backend/src/app/utils/gitlab_client.py

- **Pattern:** Python specific exception handling

- **Surfaced At:** service-layer

- **Impact:** Specific exception types caught — good error handling practice

#### Item 13

- **Source:** backend/src/app/utils/keycloak.py

- **Pattern:** Python specific exception handling

- **Surfaced At:** service-layer

- **Impact:** Specific exception types caught — good error handling practice

#### Item 14

- **Source:** backend/src/app/utils/minio_client.py

- **Pattern:** Python specific exception handling

- **Surfaced At:** service-layer

- **Impact:** Specific exception types caught — good error handling practice

#### Item 15

- **Source:** backend/src/app/services/artifact_service.py

- **Pattern:** Python HTTP error response handling

- **Surfaced At:** service-layer

- **Impact:** Specific HTTP error responses returned to client on error conditions

#### Item 16

- **Source:** backend/src/app/services/artifact_service.py

- **Pattern:** Python broad exception handler (except: or except Exception:)

- **Surfaced At:** service-layer

- **Impact:** Broad exception caught — may swallow errors. Consider using specific exception types

#### Item 17

- **Source:** backend/src/app/services/artifact_service.py

- **Pattern:** Python specific exception handling

- **Surfaced At:** service-layer

- **Impact:** Specific exception types caught — good error handling practice

#### Item 18

- **Source:** backend/src/app/services/audit_service.py

- **Pattern:** Python broad exception handler (except: or except Exception:)

- **Surfaced At:** service-layer

- **Impact:** Broad exception caught — may swallow errors. Consider using specific exception types

#### Item 19

- **Source:** backend/src/app/services/chat_service.py

- **Pattern:** Python broad exception handler (except: or except Exception:)

- **Surfaced At:** service-layer

- **Impact:** Broad exception caught — may swallow errors. Consider using specific exception types

#### Item 20

- **Source:** backend/src/app/services/chat_service.py

- **Pattern:** Python specific exception handling

- **Surfaced At:** service-layer

- **Impact:** Specific exception types caught — good error handling practice

#### Item 21

- **Source:** backend/src/app/services/chat_summary_service.py

- **Pattern:** Python broad exception handler (except: or except Exception:)

- **Surfaced At:** service-layer

- **Impact:** Broad exception caught — may swallow errors. Consider using specific exception types

#### Item 22

- **Source:** backend/src/app/services/earlyaccess_service.py

- **Pattern:** Python broad exception handler (except: or except Exception:)

- **Surfaced At:** service-layer

- **Impact:** Broad exception caught — may swallow errors. Consider using specific exception types

#### Item 23

- **Source:** backend/src/app/services/earlyaccess_service.py

- **Pattern:** Python specific exception handling

- **Surfaced At:** service-layer

- **Impact:** Specific exception types caught — good error handling practice

#### Item 24

- **Source:** backend/src/app/services/files_service.py

- **Pattern:** Python specific exception handling

- **Surfaced At:** service-layer

- **Impact:** Specific exception types caught — good error handling practice

#### Item 25

- **Source:** backend/src/app/services/help_support_service.py

- **Pattern:** Python specific exception handling

- **Surfaced At:** service-layer

- **Impact:** Specific exception types caught — good error handling practice

#### Item 26

- **Source:** backend/src/app/services/ih_service.py

- **Pattern:** Python HTTP error response handling

- **Surfaced At:** service-layer

- **Impact:** Specific HTTP error responses returned to client on error conditions

#### Item 27

- **Source:** backend/src/app/services/ih_service.py

- **Pattern:** Python specific exception handling

- **Surfaced At:** service-layer

- **Impact:** Specific exception types caught — good error handling practice

#### Item 28

- **Source:** backend/src/app/services/journey_service.py

- **Pattern:** Python broad exception handler (except: or except Exception:)

- **Surfaced At:** service-layer

- **Impact:** Broad exception caught — may swallow errors. Consider using specific exception types

#### Item 29

- **Source:** backend/src/app/services/journey_service.py

- **Pattern:** Python specific exception handling

- **Surfaced At:** service-layer

- **Impact:** Specific exception types caught — good error handling practice

#### Item 30

- **Source:** backend/src/app/services/keycloak_admin_service.py

- **Pattern:** Python specific exception handling

- **Surfaced At:** service-layer

- **Impact:** Specific exception types caught — good error handling practice

#### Item 31

- **Source:** backend/src/app/services/project_context_service.py

- **Pattern:** Python HTTP error response handling

- **Surfaced At:** service-layer

- **Impact:** Specific HTTP error responses returned to client on error conditions

#### Item 32

- **Source:** backend/src/app/services/project_context_service.py

- **Pattern:** Python broad exception handler (except: or except Exception:)

- **Surfaced At:** service-layer

- **Impact:** Broad exception caught — may swallow errors. Consider using specific exception types

#### Item 33

- **Source:** backend/src/app/services/project_context_service.py

- **Pattern:** Python specific exception handling

- **Surfaced At:** service-layer

- **Impact:** Specific exception types caught — good error handling practice

#### Item 34

- **Source:** backend/src/app/services/project_service.py

- **Pattern:** Python broad exception handler (except: or except Exception:)

- **Surfaced At:** service-layer

- **Impact:** Broad exception caught — may swallow errors. Consider using specific exception types

#### Item 35

- **Source:** backend/src/app/services/project_service.py

- **Pattern:** Python specific exception handling

- **Surfaced At:** service-layer

- **Impact:** Specific exception types caught — good error handling practice

#### Item 36

- **Source:** backend/src/app/services/project_service_new.py

- **Pattern:** Python HTTP error response handling

- **Surfaced At:** service-layer

- **Impact:** Specific HTTP error responses returned to client on error conditions

#### Item 37

- **Source:** backend/src/app/services/project_service_new.py

- **Pattern:** Python broad exception handler (except: or except Exception:)

- **Surfaced At:** service-layer

- **Impact:** Broad exception caught — may swallow errors. Consider using specific exception types

#### Item 38

- **Source:** backend/src/app/services/project_service_new.py

- **Pattern:** Python specific exception handling

- **Surfaced At:** service-layer

- **Impact:** Specific exception types caught — good error handling practice

#### Item 39

- **Source:** backend/src/app/services/reasoning_service.py

- **Pattern:** Python broad exception handler (except: or except Exception:)

- **Surfaced At:** service-layer

- **Impact:** Broad exception caught — may swallow errors. Consider using specific exception types

#### Item 40

- **Source:** backend/src/app/services/tools_service.py

- **Pattern:** Python HTTP error response handling

- **Surfaced At:** service-layer

- **Impact:** Specific HTTP error responses returned to client on error conditions

### Missing Or Weak Areas

#### Item 1

- **Issue:** No high-confidence runtime flows could be inferred

- **Why It Matters:** Cannot reconstruct reliable user journeys; behavioral documentation will be speculative

##### Affected Flows

- Login flow
- Notifications flow
- Search flow
- Detail View flow
- Moderation / Review flow
- List / Feed flow
- Flow from backend/src/app/helpers/streaming_event_handlers.py

- **Confidence:** high

- **Suggested Next Refinement:** Verify app.routes.ts exists and component files follow Angular naming conventions (*.component.ts, *.page.ts)

#### Item 2

- **Issue:** 7 flow(s) have entry points inferred from component names, not confirmed from route config

- **Why It Matters:** These flows may reference wrong page components as entry points

##### Affected Flows

- Login flow
- Notifications flow
- Search flow
- Detail View flow
- Moderation / Review flow

- **Confidence:** medium

- **Suggested Next Refinement:** Verify each flow's route in app.routes.ts and confirm component class name matches

#### Item 3

- **Issue:** 7 flow(s) could not confirm which service methods are called

- **Why It Matters:** Service interaction for these flows is inferred from service file names, not from component injection + method call evidence

##### Affected Flows

- Login flow
- Notifications flow
- Search flow
- Detail View flow
- Moderation / Review flow
- List / Feed flow

- **Confidence:** medium

- **Suggested Next Refinement:** Confirm service method names by reading component constructors and tracing this.serviceName.methodName() call sites

#### Item 4

- **Issue:** 6 flows are low-confidence — two or more of route, component, and service are unconfirmed

- **Why It Matters:** These flows are largely speculative and should not be presented as factual user journeys

##### Affected Flows

- Login flow
- Notifications flow
- Search flow
- Detail View flow
- Moderation / Review flow
- List / Feed flow

- **Confidence:** medium

- **Suggested Next Refinement:** These flows should be verified manually by inspecting route config, page components, and injected services

#### Item 5

- **Issue:** Backend endpoint details are unavailable — flow integration paths represent frontend service calls only

- **Why It Matters:** HTTP method and response shape are inferred from frontend service files; actual backend contract is unknown

##### Affected Flows

- Login flow
- Notifications flow
- Search flow
- Detail View flow
- Moderation / Review flow

- **Confidence:** low

- **Suggested Next Refinement:** Inspect the backend API or OpenAPI spec to validate URL paths and response contracts

### Remediation Notes

#### Item 1

- **Reason:** 6 flow(s) are low-confidence — route, component, or service method could not be confirmed

##### Files To Inspect

- app.routes.ts
- src/app/*/components/

- **Issue Type:** analysis-gap

#### Item 2

- **Reason:** 1 form-submit flow(s) have no confirmed service method calls — submit handlers may not be named by convention or may use inline (ngSubmit)

##### Files To Inspect

- web/src/pages/AuthLogoutPage.tsx

- **Issue Type:** missing-explicit-action

#### Item 3

- **Reason:** No test files found — runtime behavior cannot be validated against test assertions or mocked service expectations

##### Files To Inspect

_No entries found._

- **Issue Type:** missing-tests

#### Item 4

- **Reason:** 4 page-load/navigation flow(s) have no confirmed router.navigate() calls — post-action navigation is inferred

##### Files To Inspect

- web/src/components/NotificationCenter/NotificationCenter.tsx
- web/src/components/MonacoExplorer.tsx
- web/src/pages/AuthLogoutPage.tsx

- **Issue Type:** missing-explicit-action

### Confidence Notes

- 7 total flows inferred (0 high / 1 medium / 6 low confidence)
- Frontend repo: flows inferred from confirmed route config + backend controller chains
- Route-confirmed entry points: 0 of 7
- Service methods confirmed: 0 of 7 flows
- State transitions grouped into 7 workflow(s)
- 40 exception handling pattern(s) detected

### Llm Flow Descriptions

#### Item 1

- **Name:** Flow from backend/src/app/helpers/streaming_event_handlers.py

- **Business Description:** The system processes real-time streaming events by coordinating customer journey tracking, data transmission, and tool response formatting to deliver live updates to users.

### Llm Discovered Flows

#### Item 1

- **Name:** Canvas Creation and Editing Workflow

- **Trigger:** User clicks 'Create' or navigates to CanvasPage

##### Steps

- User accesses CanvasPage component
- Canvas session is initialized via useCanvasRuntimeStore
- User creates nodes via POST /api/nodes/${canvasId}
- User creates connections via POST /api/connections/${canvasId}
- User updates nodes via PUT /api/nodes/${canvasId}/${nodeId}
- Canvas is saved via PUT /api/canvas/${id}
- User can duplicate canvas via POST /api/canvas/${id}/duplicate

- **Confidence:** high

#### Item 2

- **Name:** Project Management Workflow

- **Trigger:** User navigates to ProjectsPage or ProjectDetailPage

##### Steps

- User views list of projects via GET /api/canvas?page=${page}&page_size=${pageSize}
- User selects a project to view details via ProjectDetailPage
- ProjectDetailsDataView displays project information
- User can create new project via POST /api/canvas
- User can delete project via DELETE /api/canvas/${id}
- Project data is synced via useEntitySyncStore

- **Confidence:** high

#### Item 3

- **Name:** Chat Session and Conversation Workflow

- **Trigger:** User initiates chat or opens chat interface

##### Steps

- Chat session is created via POST /api/chat/sessions
- useChatSessionRuntimeStore manages session state
- Conversation title is tracked via conversationTitleStore and conversationTitleByChatStore
- User sends messages triggering streaming events
- Chat content is managed via useTabContentStore
- Tab UI state is managed via useTabUiStore

- **Confidence:** high

#### Item 4

- **Name:** Content Preview and Media Viewing Workflow

- **Trigger:** User clicks on content to preview or views media files

##### Steps

- Preview component is rendered based on content type
- supportVideoPreviewStore manages video preview state
- FloatingVideoPreview displays video content
- FullScreenMarkdownPreview renders markdown files
- PdfPreview displays PDF documents
- PptxPreview displays PowerPoint presentations
- PreviewMarkdown handles markdown-specific rendering

- **Confidence:** high

### Llm Middleware Insights

#### Item 1

- **Source:** notification/service/app/main.py

- **Behavior:** CORS Middleware (CORSMiddleware imported but not shown configured) - Handles Cross-Origin Resource Sharing by adding appropriate headers to responses

- **Impact:** Allows or restricts cross-origin requests based on configuration. Without seeing the add_middleware call, impact depends on allowed origins, methods, and credentials settings. Affects all HTTP responses with CORS headers.

#### Item 2

- **Source:** notification/service/app/main.py

- **Behavior:** Lifespan Context Manager - Manages application lifecycle events (startup/shutdown). Starts Kafka consumer worker on startup to listen for messages

- **Impact:** Blocks application startup until Kafka worker is initialized. On shutdown, stops the worker and cleans resources. Critical for message consumption pipeline - if worker fails to start, entire application startup fails. Affects request processing availability.

#### Item 3

- **Source:** backend/src/app/main.py

- **Behavior:** CORS Middleware (CORSMiddleware imported) - Handles Cross-Origin Resource Sharing

- **Impact:** Processes CORS preflight requests and adds CORS headers to responses. Affects all cross-origin requests by allowing/denying based on configuration.

#### Item 4

- **Source:** backend/src/app/main.py

- **Behavior:** APIKeyMiddleware (custom middleware imported) - Validates API keys from requests

- **Impact:** Intercepts requests to verify API key authentication. Likely rejects unauthorized requests before they reach route handlers. Affects request flow by potentially short-circuiting to 401/403 responses. Performance impact depends on key validation logic (set lookup vs database query).

#### Item 5

- **Source:** backend/src/app/main.py

- **Behavior:** Lifespan Context Manager - Manages startup/shutdown. Initializes logging, validates DB connections, and initializes database tables

- **Impact:** Blocks application startup until database is ready and schema initialized. Startup failures prevent application from serving requests. Ensures consistent database state before accepting requests. Critical for data integrity.

### Middleware Chain

#### Item 1

- **Source:** notification/service/app/main.py

- **Middleware Name:** CORSMiddleware

- **Order:** 0

- **Purpose:** CORS handling

#### Item 2

- **Source:** backend/src/app/main.py

- **Middleware Name:** APIKeyMiddleware

- **Order:** 1

- **Purpose:** Middleware

#### Item 3

- **Source:** backend/src/app/main.py

- **Middleware Name:** CORSMiddleware

- **Order:** 2

- **Purpose:** CORS handling

#### Item 4

- **Source:** backend/src/app/main.py

- **Middleware Name:** CORSMiddleware

- **Order:** 3

- **Purpose:** CORS handling

## Business Semantics

- **System Purpose:** A collaborative content and workflow management platform that enables users to create, organize, and manage canvas-based projects with node-level editing, while providing role-based access control, audit tracking, and content moderation capabilities.

### Business Capabilities By Domain

#### Item 1

- **Domain:** Analytics & Administration

##### Capabilities

- Review operational reports
- View analytics dashboard

#### Item 2

- **Domain:** Content Management

##### Capabilities

- Add to cart
- Ask question
- Browse agent selection policies
- Browse alls
- Browse answers
- Browse archiveds
- Browse assets
- Browse assignees
- Browse blog posts
- Browse clients
- Browse contents
- Browse contexts
- Browse dbs
- Browse events
- Browse favorites
- Browse filters
- Browse get marketplace agents
- Browse get tools lists
- Browse ih models
- Browse industries
- Browse keycloak users
- Browse models
- Browse notifications
- Browse presigned urls
- Browse products
- Browse questions
- Browse readys
- Browse requests
- Browse roles
- Browse tasks
- Browse team members
- Browse templates
- Browse trees
- Browse types
- Browse unread counts
- Browse v1s
- Checkout and pay
- Create canva
- Create chat
- Create connection
- Create context
- Create create
- Create custom
- Create draft
- Create favorite
- Create generate ppt
- Create invoke
- Create mark all read
- Create node
- Create notification
- Create or edit blog post
- Create request
- Create restore
- Create save
- Create schedule or appointment
- Create stream
- Create task
- Create upload
- Create v1
- Delete canva
- Delete connection
- Delete node
- Delete template
- Download files
- Manage bookings
- Manage media library
- Publish blog post
- Update canva
- Update context
- Update draft
- Update edit
- Update node
- Update read
- Update rename
- Update task
- Update unread
- Upload files
- View agent details
- View archived details
- View audit event details
- View blog post details
- View calendar
- View canva details
- View canvas?page=${page}&page size=${pageSize} details
- View context details
- View draft details
- View event details
- View history details
- View order history
- View product details
- View question details
- View summary details
- View visualization details
- Write answer

#### Item 3

- **Domain:** Content Organization

##### Capabilities

- Browse tags
- Browse topics
- Filter by tags
- Search content

#### Item 4

- **Domain:** Governance & Administration

##### Capabilities

- Approve content
- Assign roles and permissions
- Create and assign tasks
- Manage teams or groups
- Manage users
- Reject flagged items
- Review moderation queue
- Track workflow status
- View task board

#### Item 5

- **Domain:** Notifications & Preferences

##### Capabilities

- Mark notifications as read
- Real-time messaging
- Send message
- Update notification preferences
- View conversations
- View notifications

#### Item 6

- **Domain:** User & Access

##### Capabilities

- Log in
- Manage sessions
- Register account
- Reset password

### Business Capabilities

- Add to cart
- Approve content
- Ask question
- Assign roles and permissions
- Browse agent selection policies
- Browse alls
- Browse answers
- Browse archiveds
- Browse assets
- Browse assignees
- Browse blog posts
- Browse clients
- Browse contents
- Browse contexts
- Browse dbs
- Browse events
- Browse favorites
- Browse filters
- Browse get marketplace agents
- Browse get tools lists
- Browse ih models
- Browse industries
- Browse keycloak users
- Browse models
- Browse notifications
- Browse presigned urls
- Browse products
- Browse questions
- Browse readys
- Browse requests
- Browse roles
- Browse tags
- Browse tasks
- Browse team members
- Browse templates
- Browse topics
- Browse trees
- Browse types
- Browse unread counts
- Browse v1s
- Checkout and pay
- Create and assign tasks
- Create canva
- Create chat
- Create connection
- Create context
- Create create
- Create custom
- Create draft
- Create favorite
- Create generate ppt
- Create invoke
- Create mark all read
- Create node
- Create notification
- Create or edit blog post
- Create request
- Create restore
- Create save
- Create schedule or appointment
- Create stream
- Create task
- Create upload
- Create v1
- Delete canva
- Delete connection
- Delete node
- Delete template
- Download files
- Filter by tags
- Log in
- Manage bookings
- Manage media library
- Manage sessions
- Manage teams or groups
- Manage users
- Mark notifications as read
- Publish blog post
- Real-time messaging
- Register account
- Reject flagged items
- Reset password
- Review moderation queue
- Review operational reports
- Search content
- Send message
- Track workflow status
- Update canva
- Update context
- Update draft
- Update edit
- Update node
- Update notification preferences
- Update read
- Update rename
- Update task
- Update unread
- Upload files
- View agent details
- View analytics dashboard
- View archived details
- View audit event details
- View blog post details
- View calendar
- View canva details
- View canvas?page=${page}&page size=${pageSize} details
- View context details
- View conversations
- View draft details
- View event details
- View history details
- View notifications
- View order history
- View product details
- View question details
- View summary details
- View task board
- View visualization details
- Write answer

### Process Candidates

- Answer discovery and contribution
- Authentication
- Content authoring and publishing
- Content categorization and browsing
- Content creation and discovery
- Content discovery and exploration
- Content governance and approval
- Content lifecycle management
- Content publication workflow
- Moderation review and resolution
- Notification read status management
- Notification review
- Operational analytics and reporting
- Password recovery
- Question and answer discovery
- Search and discovery
- User administration
- User onboarding

### Actor Mapping

#### Item 1

- **Actor:** Guest user

##### Capabilities

- Browse agent selection policies
- Browse alls
- Browse answers
- Browse archiveds
- Browse assets
- Browse assignees
- Browse blog posts
- Browse clients
- Browse contents
- Browse contexts
- Browse dbs
- Browse events
- Browse favorites
- Browse filters
- Browse get marketplace agents
- Browse get tools lists
- Browse ih models
- Browse industries
- Browse keycloak users
- Browse models
- Browse notifications
- Browse presigned urls
- Browse products
- Browse questions
- Browse readys
- Browse requests
- Browse roles
- Browse tags
- Browse tasks
- Browse team members
- Browse templates
- Browse topics
- Browse trees
- Browse types
- Browse unread counts
- Browse v1s
- Filter by tags
- Log in
- Register account
- Reset password
- Search content
- View agent details
- View archived details
- View audit event details
- View blog post details
- View canva details
- View canvas?page=${page}&page size=${pageSize} details
- View context details
- View draft details
- View event details
- View history details
- View product details
- View question details
- View summary details
- View visualization details

- **Confidence:** high

##### Evidence

- code signal: web/src/pages/authlogoutpage.tsx
- runtime flow: detail view flow user navigates to resource detail page
- runtime flow: login flow user submits login form
- runtime flow: moderation / review flow moderator reviews or actions a report or content item
- runtime flow: search flow user types query and triggers search

#### Item 2

- **Actor:** Authenticated user

##### Capabilities

- Ask question
- Browse agent selection policies
- Browse alls
- Browse answers
- Browse archiveds
- Browse assets
- Browse assignees
- Browse blog posts
- Browse clients
- Browse contents
- Browse contexts
- Browse dbs
- Browse events
- Browse favorites
- Browse filters
- Browse get marketplace agents
- Browse get tools lists
- Browse ih models
- Browse industries
- Browse keycloak users
- Browse models
- Browse notifications
- Browse presigned urls
- Browse products
- Browse questions
- Browse readys
- Browse requests
- Browse roles
- Browse tags
- Browse tasks
- Browse team members
- Browse templates
- Browse topics
- Browse trees
- Browse types
- Browse unread counts
- Browse v1s
- Checkout and pay
- Create and assign tasks
- Create canva
- Create chat
- Create connection
- Create context
- Create create
- Create custom
- Create draft
- Create favorite
- Create generate ppt
- Create invoke
- Create mark all read
- Create node
- Create notification
- Create or edit blog post
- Create request
- Create restore
- Create save
- Create schedule or appointment
- Create stream
- Create task
- Create upload
- Create v1
- Delete canva
- Delete connection
- Delete node
- Delete template
- Filter by tags
- Mark notifications as read
- Publish blog post
- Search content
- Update canva
- Update context
- Update draft
- Update edit
- Update node
- Update notification preferences
- Update read
- Update rename
- Update task
- Update unread
- Upload files
- View notifications
- View task board
- Write answer

- **Confidence:** high

##### Evidence

- code signal: web/src/types/notifications.ts
- code signal: web/src/utils/deletionworkflow.ts
- code signal: web/tests/stores/usetabcontentstore.test.ts
- runtime flow: login flow user submits login form
- runtime flow: notifications flow component loads or user marks notification as read

#### Item 3

- **Actor:** Moderator

##### Capabilities

- Approve content
- Reject flagged items
- Review moderation queue

- **Confidence:** high

##### Evidence

- code signal: web/src/pages/earlypreview.constants.ts
- code signal: web/src/pages/earlypreviewpage.tsx
- code signal: web/src/stores/supportvideopreviewstore.ts
- runtime flow: moderation / review flow moderator reviews or actions a report or content item

#### Item 4

- **Actor:** Admin

##### Capabilities

- Approve content
- Assign roles and permissions
- Manage teams or groups
- Manage users
- Reject flagged items
- Review moderation queue
- Review operational reports
- View analytics dashboard

- **Confidence:** high

##### Evidence

- code signal: web/postcss.config.js
- code signal: web/tailwind.config.js
- code signal: web/vite.config.ts
- code signal: web/vitest.config.ts

#### Item 5

- **Actor:** Customer

##### Capabilities

- Browse agent selection policies
- Browse alls
- Browse answers
- Browse archiveds
- Browse assets
- Browse assignees
- Browse blog posts
- Browse clients
- Browse contents
- Browse contexts
- Browse dbs
- Browse events
- Browse favorites
- Browse filters
- Browse get marketplace agents
- Browse get tools lists
- Browse ih models
- Browse industries
- Browse keycloak users
- Browse models
- Browse notifications
- Browse presigned urls
- Browse products
- Browse questions
- Browse readys
- Browse requests
- Browse roles
- Browse tags
- Browse tasks
- Browse team members
- Browse templates
- Browse topics
- Browse trees
- Browse types
- Browse unread counts
- Browse v1s
- Checkout and pay
- Create and assign tasks
- Create canva
- Create chat
- Create connection
- Create context
- Create create
- Create custom
- Create draft
- Create favorite
- Create generate ppt
- Create invoke
- Create mark all read
- Create node
- Create notification
- Create or edit blog post
- Create request
- Create restore
- Create save
- Create schedule or appointment
- Create stream
- Create task
- Create upload
- Create v1
- View agent details
- View archived details
- View audit event details
- View blog post details
- View canva details
- View canvas?page=${page}&page size=${pageSize} details
- View context details
- View draft details
- View event details
- View history details
- View product details
- View question details
- View summary details
- View visualization details

- **Confidence:** low

##### Evidence

- code signal: customer/buyer role found in codebase

#### Item 6

- **Actor:** Support Agent

##### Capabilities

- Create and assign tasks
- Create canva
- Create chat
- Create connection
- Create context
- Create create
- Create custom
- Create draft
- Create favorite
- Create generate ppt
- Create invoke
- Create mark all read
- Create node
- Create notification
- Create or edit blog post
- Create request
- Create restore
- Create save
- Create schedule or appointment
- Create stream
- Create task
- Create upload
- Create v1
- Update canva
- Update context
- Update draft
- Update edit
- Update node
- Update notification preferences
- Update read
- Update rename
- Update task
- Update unread
- View agent details
- View archived details
- View audit event details
- View blog post details
- View canva details
- View canvas?page=${page}&page size=${pageSize} details
- View context details
- View draft details
- View event details
- View history details
- View product details
- View question details
- View summary details
- View visualization details

- **Confidence:** low

##### Evidence

- code signal: support/helpdesk role found in codebase

#### Item 7

- **Actor:** Manager

##### Capabilities

- Approve content
- Assign roles and permissions
- Browse assignees
- Create and assign tasks
- Manage bookings
- Manage media library
- Manage sessions
- Manage teams or groups
- Manage users
- View analytics dashboard

- **Confidence:** low

##### Evidence

- code signal: manager/supervisor role found in codebase

### Business Rule Interpretations

- Certain routes appear restricted to authenticated users.
- Content entities follow explicit multi-state authoring and publication lifecycle.
- Content likely follows draft-to-published lifecycle states.
- Content moderation follows clear pending-to-resolved decision workflows.
- Flagged or reported items likely move through pending-to-resolved review states.
- Moderation and administration operations appear role-protected.
- Notifications support read/unread state tracking and user preference management.
- Notifications track read/unread state with optional lifecycle.
- Primary domain entities appear to follow explicit multi-state lifecycle transitions.
- Session state distinguishes authenticated and unauthenticated user access.
- Users likely can edit or modify their own contributions.
- Users likely control personal settings and preferences within authenticated areas.

### Missing Or Weak Areas

#### Item 1

- **Issue:** 7 flow(s) use inferred entry mapping (not directly route-confirmed).

- **Why It Matters:** Business capabilities tied to those flows may describe the right intent but wrong page context.

##### Affected Flows

- Login flow
- Notifications flow
- Search flow
- Detail View flow
- Moderation / Review flow
- List / Feed flow

- **Suggested Next Refinement:** Inspect route configuration and verify route-to-page mappings for those flows.

#### Item 2

- **Issue:** 7 flow(s) have partial service-method evidence.

- **Why It Matters:** Capabilities for those flows are inferred from naming and flow intent, not full method-level confirmation.

##### Affected Flows

- Login flow
- Notifications flow
- Search flow
- Detail View flow
- Moderation / Review flow
- List / Feed flow

- **Suggested Next Refinement:** Inspect page component submit handlers and service methods to confirm business action boundaries.

#### Item 3

- **Issue:** 92 capability(ies) inferred with medium confidence from naming and structure evidence.

- **Why It Matters:** Product-level interpretation may be directionally correct but not fully explicit in source behavior.

##### Affected Flows

- Reset password
- Browse answers
- Write answer
- Publish blog post

- **Suggested Next Refinement:** Review domain service method names and route labels for explicit business vocabulary.

### Confidence Notes

- 119 business capabilities identified across 6 domains.
- 26 capabilities are strongly supported by runtime flow or route evidence.
- 92 capabilities are medium-confidence inferences from static structure and naming.
- 13 specific business domain(s) detected in repository structure.
- 7 runtime flow(s) were translated into process-level semantics.

### Llm Refined Capabilities

- Create and manage canvas projects
- Organize content through node-based structures
- Duplicate and version canvas designs
- Manage user roles and permissions
- Track audit events and system changes
- Authenticate users via Keycloak integration
- Moderate and review content
- Browse and search assets and contexts
- Manage attachments and metadata
- Handle batch operations on canvas items

- **Primary Domain:** Content Management & Collaboration Platform

### Llm Actor Mapping

#### Item 1

- **Actor:** Guest User

- **Intent:** Explore platform capabilities and content without commitment or authentication

##### Capabilities

- Browse and search assets and contexts
- Browse agent selection policies

#### Item 2

- **Actor:** Authenticated User

- **Intent:** Create, organize, and manage personal canvas projects with full editing capabilities

##### Capabilities

- Create and manage canvas projects
- Organize content through node-based structures
- Duplicate and version canvas designs
- Manage attachments and metadata
- Browse and search assets and contexts
- Handle batch operations on canvas items

#### Item 3

- **Actor:** Collaborator

- **Intent:** Contribute to shared canvas projects and access content based on assigned permissions

##### Capabilities

- Organize content through node-based structures
- Manage attachments and metadata
- Browse and search assets and contexts
- Handle batch operations on canvas items

#### Item 4

- **Actor:** Content Moderator

- **Intent:** Review, approve, and enforce content quality standards across the platform

##### Capabilities

- Moderate and review content
- Approve content
- Reject flagged items
- Track audit events and system changes
- Browse and search assets and contexts

#### Item 5

- **Actor:** Administrator

- **Intent:** Manage platform users, roles, permissions, and maintain system integrity

##### Capabilities

- Manage user roles and permissions
- Assign roles and permissions
- Manage teams or groups
- Manage users
- Track audit events and system changes
- Authenticate users via Keycloak integration

#### Item 6

- **Actor:** Project Owner

- **Intent:** Create, control, and oversee canvas projects with full governance and sharing capabilities

##### Capabilities

- Create and manage canvas projects
- Organize content through node-based structures
- Duplicate and version canvas designs
- Manage user roles and permissions
- Manage attachments and metadata
- Browse and search assets and contexts
- Handle batch operations on canvas items

### Llm Business Rule Interpretations

#### Item 1

- **Rule:** Authentication Required for Route Access

- **Interpretation:** Only users who have logged in and verified their identity can access the platform's features and content. Anonymous or unauthenticated visitors cannot view, create, or interact with any projects or data.

- **Impact:** Without this rule, the platform would be completely open to the public. Sensitive project data, user information, and collaborative work would be exposed to anyone with internet access. The platform would lose all ability to track who did what, making accountability impossible and creating serious security and privacy violations.

#### Item 2

- **Rule:** Multi-State Content Lifecycle (Draft to Published)

- **Interpretation:** Content moves through defined stages: creators start with draft versions, make edits, and then formally publish content when ready. Published content is treated as official and stable, while drafts remain works-in-progress.

- **Impact:** Without this rule, every change would immediately be visible to all users, creating confusion about which version is current. Users couldn't safely experiment or prepare content before sharing. There would be no distinction between incomplete work and finished deliverables, making collaboration chaotic and reducing content quality.

#### Item 3

- **Rule:** Content Moderation Workflow (Pending to Resolved)

- **Interpretation:** When content is flagged or reported as problematic, it enters a review queue in 'pending' status. Moderators examine it and make a decision (approve, reject, or request changes), moving it to 'resolved' status with a documented outcome.

- **Impact:** Without this rule, reported content would have no formal review process. Inappropriate, harmful, or policy-violating content could remain on the platform indefinitely. The platform would have no way to respond to user complaints or maintain community standards, leading to a degraded user experience and potential legal liability.

#### Item 4

- **Rule:** Role-Based Access Control for Moderation and Administration

- **Interpretation:** Only users assigned specific roles (such as moderator or administrator) can perform sensitive operations like reviewing flagged content, managing user permissions, or enforcing policies. Regular users cannot access these functions regardless of their other permissions.

- **Impact:** Without this rule, any user could delete content, ban other users, or change platform settings. This would enable malicious users to sabotage the platform, delete others' work, or grant themselves unauthorized access. The platform would lose all governance and become unusable.

## Documentation

- **Summary:** This e-commerce platform integrates collaborative content and workflow management capabilities, enabling users to create, organize, and manage canvas-based projects with granular node-level editing and role-based access controls. The system serves six distinct user personas—Admins, Managers, Moderators, Support Agents, Authenticated Users, and Guests—each with tailored permissions for core functions including content approval, moderation, asset management, and customer support. Key business capabilities encompass shopping workflows (add to cart), content governance (approve content, moderation review), knowledge management (ask questions, browse answers), and administrative functions (assign roles, manage policies). The platform provides comprehensive audit tracking and content moderation workflows to ensure data integrity and compliance across all user interactions.

### Sections

#### Item 1

- **Title:** Executive Summary

- **Body:** This e-commerce platform integrates collaborative content and workflow management capabilities, enabling users to create, organize, and manage canvas-based projects with granular node-level editing and role-based access controls. The system serves six distinct user personas—Admins, Managers, Moderators, Support Agents, Authenticated Users, and Guests—each with tailored permissions for core functions including content approval, moderation, asset management, and customer support. Key business capabilities encompass shopping workflows (add to cart), content governance (approve content, moderation review), knowledge management (ask questions, browse answers), and administrative functions (assign roles, manage policies). The platform provides comprehensive audit tracking and content moderation workflows to ensure data integrity and compliance across all user interactions.

Repository: /tmp/a2a-repo-NBmlhI
Generated from repository analysis using static code patterns and inferred semantics.

#### Item 2

- **Title:** Actors

- **Body:** - Admin
- Authenticated user
- Customer
- Guest user
- Manager
- Moderator
- Support Agent

#### Item 3

- **Title:** Business Capabilities

- **Body:** - Alembic Version Operations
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

#### Item 4

- **Title:** Functional Workflows

- **Body:** ### Alembic Version Operations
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

#### Item 5

- **Title:** Business Rules

- **Body:** - Authentication is required for protected user operations.
- Role-based or permission-based access control governs sensitive operations.
- Content or entity status directly controls visibility and accessibility to users.

#### Item 6

- **Title:** System Interactions

- **Body:** The platform coordinates user-facing features through API and component layers. Inferred interaction patterns follow standard web application design with frontend-to-service communication.

| Area | Observation |
| --- | --- |
| API Endpoints Detected | 93 |
| State Transitions Observed | 20 |
| Domain Entity Candidates | 229 |
| Component Files | 122 |
| Service Files | 25 |

#### Item 7

- **Title:** Assumptions and Open Questions

- **Body:** - Static analysis infers intent from naming patterns and structural evidence; runtime behavior may differ.
- Some routes or API-like constructs may originate from frontend navigation rather than backend services.
- Actor roles are inferred from evidence and may not capture all possible system users.
- Business capabilities are derived from keywords and patterns; manual review is recommended to validate domain accuracy.

#### Item 8

- **Title:** Gap Analysis

- **Body:** - **Incomplete capability coverage**: Only 12 documented capabilities listed against 93 API endpoints and 229 domain entities suggests significant undocumented features; 92 capabilities inferred with medium confidence lack explicit documentation validation
- **Weak flow evidence**: 7 flows rely on inferred entry mapping without direct route confirmation and 7 flows have only partial service-method evidence, indicating documentation may not reflect actual runtime behavior
- **Capability-to-endpoint mismatch**: High ratio of endpoints (93) to documented capabilities (12) suggests either documentation is severely incomplete or many endpoints serve undocumented or internal purposes not validated against code

#### Item 9

- **Title:** Technical Appendix

- **Body:** ### Functional Module Overview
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

- **Documentation Markdown:** # Functional Specification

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

## Diagrams

### Diagrams

#### Item 1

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

##### Evidence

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

#### Item 2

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

##### Evidence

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

#### Item 3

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

##### Evidence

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

#### Item 4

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

##### Evidence

- dep:web/tailwind.config.js imports ./library/tailwind.config.js
- dep:web/vite.config.ts imports path
- dep:web/vite.config.ts imports url
- dep:web/vite.config.ts imports @vitejs/plugin-react
- dep:web/vite.config.ts imports autoprefixer
- dep:web/vite.config.ts imports tailwindcss
- dep:web/vite.config.ts imports vitest/config
- dep:web/vitest.config.ts imports vitest/config

- **Confidence:** medium

#### Item 5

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

##### Evidence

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

#### Item 6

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

##### Evidence

- flow:Flow from backend/src/app/helpers/streaming_event_handlers.py
- trigger:HTTP request received at controller/handler
- flow:Login flow
- trigger:User submits login form

- **Confidence:** low

### Skipped Diagrams

#### Item 1

- **Type:** workflow-state

- **Reason:** Workflow states exist but do not show enough meaningful transition progression for a reliable lifecycle diagram

### Llm Enriched Domain Model

#### Entities

- Canvas
- Node
- Connection
- ChatSession
- AuditEvent

#### Relationships

##### Item 1

- **From:** User

- **To:** Project

- **Type:** has-many

- **Label:** creates and manages

##### Item 2

- **From:** Project

- **To:** Canvas

- **Type:** has-many

- **Label:** contains

##### Item 3

- **From:** Canvas

- **To:** Node

- **Type:** has-many

- **Label:** contains

##### Item 4

- **From:** Canvas

- **To:** Connection

- **Type:** has-many

- **Label:** defines relationships between

##### Item 5

- **From:** Node

- **To:** Connection

- **Type:** has-many

- **Label:** participates in

##### Item 6

- **From:** User

- **To:** ChatSession

- **Type:** has-many

- **Label:** initiates

##### Item 7

- **From:** Canvas

- **To:** Attachment

- **Type:** has-many

- **Label:** references

##### Item 8

- **From:** Node

- **To:** Attachment

- **Type:** has-many

- **Label:** references

##### Item 9

- **From:** User

- **To:** Notification

- **Type:** has-many

- **Label:** receives

##### Item 10

- **From:** Project

- **To:** Notification

- **Type:** has-many

- **Label:** generates

##### Item 11

- **From:** User

- **To:** AuditEvent

- **Type:** has-many

- **Label:** performs actions tracked by

##### Item 12

- **From:** Canvas

- **To:** AuditEvent

- **Type:** has-many

- **Label:** generates

##### Item 13

- **From:** Node

- **To:** AuditEvent

- **Type:** has-many

- **Label:** generates

##### Item 14

- **From:** Auth

- **To:** User

- **Type:** references

- **Label:** authenticates

##### Item 15

- **From:** Agent Model

- **To:** ChatSession

- **Type:** references

- **Label:** powers

## Critic

- **Confidence Score:** 60

### Issues

- API-related evidence exists, but runtime flow confirmation remains weak
- State transition evidence is weak and does not establish a reliable lifecycle

### Unsupported Claims

- Integration behavior is asserted, but only inferred indicators were found without explicit integration evidence
- Workflow claims exist without confirmed route/component/service evidence
- Workflow behavior is inferred, but confirmed route+component+service-method chains are incomplete

### Contradictions

- Diagrams depict integrations, but static analysis did not provide explicit confirmation for those integrations

### Missing Coverage

- No explicit external integration evidence was confirmed; integration references appear inferred or indirect

### Llm Semantic Issues

- E-commerce capability ('Add to cart') claimed as core business capability but no cart, checkout, or payment-related endpoints exist in confirmed API surface; contradicts stated system purpose as collaborative content/workflow platform.
- Role-based access control claimed as key feature but no endpoints for role assignment, permission management, or access control configuration are present in confirmed APIs; 'Assign roles and permissions' listed as capability without supporting evidence.
- Content moderation and approval workflows claimed as comprehensive capabilities, but no endpoints for content review, approval state transitions, or moderation queues are confirmed; 'Approve content' capability unsupported.
- Audit tracking claimed as comprehensive feature across all user interactions, but no audit log retrieval, event history, or tracking endpoints are present in confirmed API surface.
- Six distinct user personas with 'tailored permissions' described, but no authentication, authorization, or user management endpoints confirmed; permission model remains entirely unvalidated.
- Knowledge management capabilities ('Ask question', 'Browse answers') claimed but no Q&A, discussion, or knowledge base endpoints present in confirmed APIs.
- Asset management capability claimed but 'Browse assets' endpoint not confirmed in code; only canvas and node endpoints validated.
- System described as 'e-commerce platform' in opening but primary API surface (canvas, nodes) shows no e-commerce functionality; fundamental purpose contradiction.
- State transitions and lifecycle management claimed for content/workflows but confirmed endpoints show no status fields, workflow state endpoints, or transition mechanisms.

- **Llm Overall Assessment:** Documentation significantly overstates system capabilities by claiming e-commerce, comprehensive moderation, audit tracking, and role-based access features that lack any API or code evidence. The actual system appears to be a canvas/node-based editor with minimal confirmed functionality, making the documentation misleading about scope and maturity.

### Llm Consistency Issues

- Business Semantics Agent describes a 'collaborative content and workflow management platform' while Documentation Agent frames it as an 'e-commerce platform' with collaborative capabilities—conflicting primary system classification
- Documentation Agent mentions six user personas (Admins, Managers, Moderators, Support Agents, Authenticated Users, Guests) but Business Semantics Agent only implies role-based access without enumerating specific personas—incomplete persona alignment
- Runtime Agent lists 'Notifications flow' as a core flow, but neither Business Semantics nor Documentation Agent explicitly mention notifications as a capability—missing feature coverage consistency
- Business Semantics Agent emphasizes 'canvas-based projects with node-level editing' as primary capability, while Documentation Agent describes this as integrated capability within e-commerce context—inconsistent framing of core vs. secondary features
- Diagram Agent references 'customer support' in architecture context (implied by Support Agents persona), but Business Semantics Agent makes no mention of customer support functionality—scope definition mismatch

### Llm Remediation Suggestions

- Establish a canonical system classification: Require all agents to agree on primary system type (collaborative content management platform vs. e-commerce platform with collaboration features) by creating a shared system definition document that agents reference before analysis
- Implement cross-agent persona validation: Create a master persona matrix that all agents must reference and validate against, ensuring Documentation Agent's six personas are either confirmed or reconciled by Business Semantics and Runtime agents before final output
- Add feature completeness verification: Require Runtime Agent to validate that all flows it identifies have corresponding capabilities documented by Business Semantics Agent and included in Documentation Agent's feature list, with explicit flagging of gaps

- **Llm Doc Quality Score:** 4

### Llm Doc Quality Feedback

- Executive Summary is identical to opening paragraph - redundant and wastes space
- Business Capabilities list is incomplete and truncated mid-item ('Browse Presigned Ope' appears cut off)
- Actors list contains 7 items but introduction claims 'six distinct user personas' - inconsistency
- Mismatch between stated capabilities (shopping, content approval, moderation) and actual business capabilities list which appears auto-generated and poorly organized
- No clear mapping between user personas and their specific permissions or capabilities
- Vague claims like 'comprehensive audit tracking' lack supporting details or implementation specifics
- Repository path and generation method noted but no timestamp or version information provided
- Business capabilities appear to be raw database/API operation names rather than user-facing business functions
- No functional requirements, use cases, or workflows documented
- No system architecture, data models, or technical specifications provided
- Missing critical sections: system constraints, dependencies, integration points, error handling
- Non-technical stakeholders cannot understand 'Alembic Version Operations' or 'Bedrock Operations' terminology
- No acceptance criteria or success metrics defined
- Unclear distinction between 'Customer' and 'Authenticated user' in actors list
- Document appears to be auto-generated without human review or curation
- No table of contents, navigation aids, or document structure beyond basic headings
