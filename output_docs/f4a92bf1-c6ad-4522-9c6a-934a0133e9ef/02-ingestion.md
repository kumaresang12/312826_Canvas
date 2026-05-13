# Repository Ingestion

Generated at: 2026-05-13T09:03:05.975Z

## Tech Stack Profile

### Languages

- JavaScript
- Python
- SQL
- Shell
- TypeScript
- YAML

### Frameworks

- React (high)
- Vue (medium)

### Build Files

- package.json
- web/package.json
- web/library/package.json
- vscode-fork/package.json
- notification/Makefile
- notification/service/pyproject.toml
- notification/library/pyproject.toml
- backend/pyproject.toml

### Config Files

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

### Deployment Descriptors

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

### Test Structure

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

## Module Map

### Item 1

- **Module:** .git

- **Path:** .git

- **File Count:** 26

### Item 2

- **Module:** .github

- **Path:** .github

- **File Count:** 3

### Item 3

- **Module:** backend

- **Path:** backend

- **File Count:** 4415

### Item 4

- **Module:** docs

- **Path:** docs

- **File Count:** 42

### Item 5

- **Module:** notification

- **Path:** notification

- **File Count:** 69

### Item 6

- **Module:** output_docs

- **Path:** output_docs

- **File Count:** 9

### Item 7

- **Module:** vscode-fork

- **Path:** vscode-fork

- **File Count:** 13

### Item 8

- **Module:** web

- **Path:** web

- **File Count:** 543

## Entry Points

_No entries found._

## Bounded Contexts

### Item 1

- **Name:** DB

#### Evidence

- Django app: db (models.py)

### Item 2

- **Name:** Reinvention Notification

#### Evidence

- Django app: reinvention_notifications (models.py)
- Django app: reinvention_notifications (serializers.py)

- **Repo Path:** /tmp/a2a-repo-NBmlhI

- **Repo Name:** 

- **Role:** unknown

## Architecture Style

### Item 1

- **Pattern:** Layered Architecture (UI/Services/Models)

- **Confidence:** high

#### Evidence

- Detected layered folders (core/services/models/layout/shared)

## Repository Type

- **Classification:** monorepo

- **Confidence:** high

### Reasoning

- Found frontend framework: React, Vue
- Found JSX/TSX/Vue files
- Found database/migration files
- Found test files at repo root (library pattern)
- Found 2 workspace packages (monorepo indicator)
- Found lerna.json or pnpm-workspace.yaml

## Repo Signals

### Strengths

#### Item 1

- **Signal:** Has Documentation

- **Evidence:** Found 62 documentation files

#### Item 2

- **Signal:** Has Deployment Config

- **Evidence:** Found 37 deployment configuration files

### Weaknesses

_No entries found._

### Gaps

#### Item 1

- **Signal:** Weak Structured Unit Test Coverage

- **Evidence:** No structured unit test coverage detected for components/services

- **Gap Classification:** Repo Maturity Gap

## Key Architectural Insights

- Real API integration clues detected (API/HTTP client files present)

## Api Integration Signals

- **Classification:** api-ready

### Evidence

- Http client usage detected in source code
- Mock-data files/folders detected (9)

## Technical Artifacts

### Technical Artifacts

_No entries found._

### Scaffolding Or Placeholder Areas

_No entries found._

### Supporting Infrastructure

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

## Scaffolding Or Placeholder Areas

_No entries found._

## Inferred Domain Groups

### Item 1

- **Domain:** Domain Modules

#### Modules

- DB

### Item 2

- **Domain:** User & Access

#### Modules

- Reinvention Notification

- **System Overview:** A monorepo containing a full-stack web application with React and Vue frontends, Python/Node.js backend services, and notification systems. Implements layered architecture separating UI, services, and data models with deployment configurations and comprehensive documentation. Includes a forked VSCode extension module suggesting IDE integration capabilities.

- **Primary Domain:** Web application platform with notification services
