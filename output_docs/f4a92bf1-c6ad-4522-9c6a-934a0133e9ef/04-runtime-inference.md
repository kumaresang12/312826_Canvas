# Runtime Behavior Inference

Generated at: 2026-05-13T09:03:05.989Z

## Technical Sequence Flows

### Item 1

- **Name:** Login flow

- **Flow Type:** form-submit

- **Trigger:** User submits login form

- **Entry Point:** AuthLogoutPage.tsx (entry inferred from component/service usage, not directly confirmed from route config)

- **Route Confirmed:** No

- **Component Confirmed:** Yes

#### Service Methods Confirmed

_No entries found._

#### Service Path

_No entries found._

#### Integration Path

- service interaction not confirmed from static evidence

#### Result

- auth state updated
- token stored
- navigate to home or dashboard

- **Confidence:** low

#### Evidence

- component: web/src/pages/AuthLogoutPage.tsx
- submit handlers: handleBackToLogin

#### Steps

- 1. User navigates to AuthLogoutPage.tsx (entry inferred from component/service usage, not directly confirmed from route config)
- 4. User action triggers: handleBackToLogin

### Item 2

- **Name:** Notifications flow

- **Flow Type:** page-load

- **Trigger:** Component loads or user marks notification as read

- **Entry Point:** NotificationCenter.tsx (entry inferred from component/service usage, not directly confirmed from route config)

- **Route Confirmed:** No

- **Component Confirmed:** Yes

#### Service Methods Confirmed

_No entries found._

#### Service Path

_No entries found._

#### Integration Path

- service interaction not confirmed from static evidence

#### Result

- notifications fetched on init
- read status updated via service call

- **Confidence:** low

#### Evidence

- component: web/src/components/NotificationCenter/NotificationCenter.tsx
- ngOnInit calls: effect.return (), effect.closePanel(), effect.return (), effect.trim()

#### Steps

- 1. User navigates to NotificationCenter.tsx (entry inferred from component/service usage, not directly confirmed from route config)
- 2. ngOnInit: effect.return (), effect.closePanel(), effect.return (), effect.trim()

### Item 3

- **Name:** Search flow

- **Flow Type:** navigation-search

- **Trigger:** User types query and triggers search

- **Entry Point:** MonacoExplorer.tsx (entry inferred from component/service usage, not directly confirmed from route config)

- **Route Confirmed:** No

- **Component Confirmed:** Yes

#### Service Methods Confirmed

_No entries found._

#### Service Path

_No entries found._

#### Integration Path

- service interaction not confirmed from static evidence

#### Result

- service called with query params
- results list rendered

- **Confidence:** low

#### Evidence

- component: web/src/components/MonacoExplorer.tsx

#### Steps

- 1. User navigates to MonacoExplorer.tsx (entry inferred from component/service usage, not directly confirmed from route config)

### Item 4

- **Name:** Detail View flow

- **Flow Type:** page-load

- **Trigger:** User navigates to resource detail page

- **Entry Point:** AuthLogoutPage.tsx (entry inferred from component/service usage, not directly confirmed from route config)

- **Route Confirmed:** No

- **Component Confirmed:** Yes

#### Service Methods Confirmed

_No entries found._

#### Service Path

_No entries found._

#### Integration Path

- service interaction not confirmed from static evidence

#### Result

- resource loaded by route param ID on init
- data rendered in view

- **Confidence:** low

#### Evidence

- component: web/src/pages/AuthLogoutPage.tsx
- submit handlers: handleBackToLogin

#### Steps

- 1. User navigates to AuthLogoutPage.tsx (entry inferred from component/service usage, not directly confirmed from route config)
- 4. User action triggers: handleBackToLogin

### Item 5

- **Name:** Moderation / Review flow

- **Flow Type:** review-moderation

- **Trigger:** Moderator reviews or actions a report or content item

- **Entry Point:** EarlyPreviewPage.tsx (entry inferred from component/service usage, not directly confirmed from route config)

- **Route Confirmed:** No

- **Component Confirmed:** Yes

#### Service Methods Confirmed

_No entries found._

#### Service Path

_No entries found._

#### Integration Path

- service interaction not confirmed from static evidence

#### Result

- status updated via service
- UI reflects new moderation state

- **Confidence:** low

#### Evidence

- component: web/src/pages/EarlyPreviewPage.tsx
- submit handlers: submitEarlyPreviewRequest, handleSubmit

#### Steps

- 1. User navigates to EarlyPreviewPage.tsx (entry inferred from component/service usage, not directly confirmed from route config)
- 4. User action triggers: submitEarlyPreviewRequest, handleSubmit

### Item 6

- **Name:** List / Feed flow

- **Flow Type:** page-load

- **Trigger:** User navigates to list or feed page

- **Entry Point:** DashboardPage.tsx (entry inferred from component/service usage, not directly confirmed from route config)

- **Route Confirmed:** No

- **Component Confirmed:** Yes

#### Service Methods Confirmed

_No entries found._

#### Service Path

_No entries found._

#### Integration Path

- service interaction not confirmed from static evidence

#### Result

- service.getAll() or equivalent called on ngOnInit
- items rendered in template

- **Confidence:** low

#### Evidence

- component: web/src/pages/DashboardPage.tsx

#### Steps

- 1. User navigates to DashboardPage.tsx (entry inferred from component/service usage, not directly confirmed from route config)

### Item 7

- **Name:** Flow from backend/src/app/helpers/streaming_event_handlers.py

- **Flow Type:** backend-chain

- **Trigger:** HTTP request received at controller/handler

- **Entry Point:** backend/src/app/helpers/streaming_event_handlers.py

- **Route Confirmed:** No

- **Component Confirmed:** No

#### Service Methods Confirmed

_No entries found._

#### Service Path

- app.helpers.journey_helpers
- app.helpers.streaming_helpers
- app.helpers.tool_response_handlers

#### Integration Path

_No entries found._

#### Result

- response returned to client

- **Confidence:** medium

#### Evidence

- imports: json, logging, uuid, re, os, typing, urllib.parse, app.helpers.journey_helpers

#### Steps

- backend/src/app/helpers/streaming_event_handlers.py
- app.helpers.journey_helpers
- app.helpers.streaming_helpers
- app.helpers.tool_response_handlers

## State Transitions

### Item 1

- **State:** idle

- **Transition:** Status assigned in web/src/hooks/sessionTypes.ts

- **Source:** web/src/hooks/sessionTypes.ts

### Item 2

- **State:** pkce_state

- **Transition:** STATE assigned in web/src/auth/authUtils.ts

- **Source:** web/src/auth/authUtils.ts

### Item 3

- **State:** loading

- **Transition:** Status assigned in web/src/auth/types.ts

- **Source:** web/src/auth/types.ts

### Item 4

- **State:** unauthenticated

- **Transition:** status assigned in web/src/auth/context/AuthProvider.tsx

- **Source:** web/src/auth/context/AuthProvider.tsx

### Item 5

- **State:** authenticated

- **Transition:** status assigned in web/src/auth/context/AuthProvider.tsx

- **Source:** web/src/auth/context/AuthProvider.tsx

### Item 6

- **State:** error

- **Transition:** status assigned in web/src/auth/context/AuthProvider.tsx

- **Source:** web/src/auth/context/AuthProvider.tsx

### Item 7

- **State:** paused

- **Transition:** status assigned in web/src/data/mockDraftsApiResponse.ts

- **Source:** web/src/data/mockDraftsApiResponse.ts

### Item 8

- **State:** draft

- **Transition:** Status assigned in web/src/components/journey-flow/JourneyFlowDiagramReactFlowView.tsx

- **Source:** web/src/components/journey-flow/JourneyFlowDiagramReactFlowView.tsx

### Item 9

- **State:** ACTIVE

- **Transition:** status assigned in web/src/utils/journeyFlowTypesV2.ts

- **Source:** web/src/utils/journeyFlowTypesV2.ts

### Item 10

- **State:** pending

- **Transition:** Status assigned in web/src/mocks/notificationFixtures.ts

- **Source:** web/src/mocks/notificationFixtures.ts

### Item 11

- **State:** ready

- **Transition:** status assigned in web/tests/components/AppShell.concurrent.test.tsx

- **Source:** web/tests/components/AppShell.concurrent.test.tsx

### Item 12

- **State:** read

- **Transition:** Status assigned in web/src/types/notifications.ts

- **Source:** web/src/types/notifications.ts

### Item 13

- **State:** unread

- **Transition:** status assigned in web/src/stores/notificationStore.ts

- **Source:** web/src/stores/notificationStore.ts

### Item 14

- **State:** pending

- **Transition:** Status assigned in web/src/mocks/notificationFixtures.ts

- **Source:** web/src/mocks/notificationFixtures.ts

### Item 15

- **State:** completed

- **Transition:** Status assigned in web/src/mocks/notificationFixtures.ts

- **Source:** web/src/mocks/notificationFixtures.ts

### Item 16

- **State:** Success

- **Transition:** Status assigned in web/src/components/StepExecutionHistory.tsx

- **Source:** web/src/components/StepExecutionHistory.tsx

### Item 17

- **State:** loading

- **Transition:** Status assigned in web/src/auth/types.ts

- **Source:** web/src/auth/types.ts

### Item 18

- **State:** error

- **Transition:** status assigned in web/src/auth/context/AuthProvider.tsx

- **Source:** web/src/auth/context/AuthProvider.tsx

### Item 19

- **State:** completed

- **Transition:** Status assigned in web/src/mocks/notificationFixtures.ts

- **Source:** web/src/mocks/notificationFixtures.ts

### Item 20

- **State:** execution_completed

- **Transition:** status assigned in backend/src/app/helpers/streaming_event_handlers.py

- **Source:** backend/src/app/helpers/streaming_event_handlers.py

## End To End Transaction Paths

### Item 1

- **Name:** Flow from backend/src/app/helpers/streaming_event_handlers.py

#### Chain

- backend/src/app/helpers/streaming_event_handlers.py
- app.helpers.journey_helpers
- app.helpers.streaming_helpers
- app.helpers.tool_response_handlers

- **Confidence:** medium

## Workflow State Transitions

### Item 1

- **Workflow:** Authentication

#### States

- idle
- pkce_state
- loading
- unauthenticated
- authenticated
- error

#### Transitions

##### Item 1

- **From:** previous state

- **To:** idle

- **Trigger:** Status assigned in web/src/hooks/sessionTypes.ts

- **Source:** web/src/hooks/sessionTypes.ts

##### Item 2

- **From:** previous state

- **To:** pkce_state

- **Trigger:** STATE assigned in web/src/auth/authUtils.ts

- **Source:** web/src/auth/authUtils.ts

##### Item 3

- **From:** previous state

- **To:** loading

- **Trigger:** Status assigned in web/src/auth/types.ts

- **Source:** web/src/auth/types.ts

##### Item 4

- **From:** previous state

- **To:** unauthenticated

- **Trigger:** status assigned in web/src/auth/context/AuthProvider.tsx

- **Source:** web/src/auth/context/AuthProvider.tsx

##### Item 5

- **From:** previous state

- **To:** authenticated

- **Trigger:** status assigned in web/src/auth/context/AuthProvider.tsx

- **Source:** web/src/auth/context/AuthProvider.tsx

##### Item 6

- **From:** previous state

- **To:** error

- **Trigger:** status assigned in web/src/auth/context/AuthProvider.tsx

- **Source:** web/src/auth/context/AuthProvider.tsx

### Item 2

- **Workflow:** Content Lifecycle

#### States

- paused
- draft

#### Transitions

##### Item 1

- **From:** previous state

- **To:** paused

- **Trigger:** status assigned in web/src/data/mockDraftsApiResponse.ts

- **Source:** web/src/data/mockDraftsApiResponse.ts

##### Item 2

- **From:** previous state

- **To:** draft

- **Trigger:** Status assigned in web/src/components/journey-flow/JourneyFlowDiagramReactFlowView.tsx

- **Source:** web/src/components/journey-flow/JourneyFlowDiagramReactFlowView.tsx

### Item 3

- **Workflow:** CRUD Operations

#### States

- ACTIVE

#### Transitions

##### Item 1

- **From:** previous state

- **To:** ACTIVE

- **Trigger:** status assigned in web/src/utils/journeyFlowTypesV2.ts

- **Source:** web/src/utils/journeyFlowTypesV2.ts

### Item 4

- **Workflow:** Moderation/Review

#### States

- pending

#### Transitions

##### Item 1

- **From:** previous state

- **To:** pending

- **Trigger:** Status assigned in web/src/mocks/notificationFixtures.ts

- **Source:** web/src/mocks/notificationFixtures.ts

### Item 5

- **Workflow:** Notification State

#### States

- ready
- read
- unread
- pending
- completed

#### Transitions

##### Item 1

- **From:** previous state

- **To:** ready

- **Trigger:** status assigned in web/tests/components/AppShell.concurrent.test.tsx

- **Source:** web/tests/components/AppShell.concurrent.test.tsx

##### Item 2

- **From:** previous state

- **To:** read

- **Trigger:** Status assigned in web/src/types/notifications.ts

- **Source:** web/src/types/notifications.ts

##### Item 3

- **From:** previous state

- **To:** unread

- **Trigger:** status assigned in web/src/stores/notificationStore.ts

- **Source:** web/src/stores/notificationStore.ts

##### Item 4

- **From:** previous state

- **To:** pending

- **Trigger:** Status assigned in web/src/mocks/notificationFixtures.ts

- **Source:** web/src/mocks/notificationFixtures.ts

##### Item 5

- **From:** previous state

- **To:** completed

- **Trigger:** Status assigned in web/src/mocks/notificationFixtures.ts

- **Source:** web/src/mocks/notificationFixtures.ts

### Item 6

- **Workflow:** Form/Loading State

#### States

- Success
- loading
- error

#### Transitions

##### Item 1

- **From:** previous state

- **To:** Success

- **Trigger:** Status assigned in web/src/components/StepExecutionHistory.tsx

- **Source:** web/src/components/StepExecutionHistory.tsx

##### Item 2

- **From:** previous state

- **To:** loading

- **Trigger:** Status assigned in web/src/auth/types.ts

- **Source:** web/src/auth/types.ts

##### Item 3

- **From:** previous state

- **To:** error

- **Trigger:** status assigned in web/src/auth/context/AuthProvider.tsx

- **Source:** web/src/auth/context/AuthProvider.tsx

### Item 7

- **Workflow:** Order/Transaction

#### States

- completed
- execution_completed

#### Transitions

##### Item 1

- **From:** previous state

- **To:** completed

- **Trigger:** Status assigned in web/src/mocks/notificationFixtures.ts

- **Source:** web/src/mocks/notificationFixtures.ts

##### Item 2

- **From:** previous state

- **To:** execution_completed

- **Trigger:** status assigned in backend/src/app/helpers/streaming_event_handlers.py

- **Source:** backend/src/app/helpers/streaming_event_handlers.py

## Cron Batch Jobs

### Item 1

- **Source:** web/src/hooks/use-websocket.ts

- **Indicator:** Timer/scheduler-based polling or background task

### Item 2

- **Source:** web/src/hooks/useNotificationRealtime.ts

- **Indicator:** Timer/scheduler-based polling or background task

### Item 3

- **Source:** vscode-fork/src/canvas/canvas-panel.ts

- **Indicator:** Web Worker detected — offloads work to background thread

## Exception Handling Behavior

### Item 1

- **Source:** notification/service/app/config.py

- **Pattern:** Python broad exception handler (except: or except Exception:)

- **Surfaced At:** service-layer

- **Impact:** Broad exception caught — may swallow errors. Consider using specific exception types

### Item 2

- **Source:** notification/service/app/security.py

- **Pattern:** Python specific exception handling

- **Surfaced At:** service-layer

- **Impact:** Specific exception types caught — good error handling practice

### Item 3

- **Source:** notification/service/app/ws/notifications.py

- **Pattern:** Python specific exception handling

- **Surfaced At:** service-layer

- **Impact:** Specific exception types caught — good error handling practice

### Item 4

- **Source:** notification/service/app/services/kafka_consumer_worker.py

- **Pattern:** Python broad exception handler (except: or except Exception:)

- **Surfaced At:** service-layer

- **Impact:** Broad exception caught — may swallow errors. Consider using specific exception types

### Item 5

- **Source:** notification/service/app/db/init_db.py

- **Pattern:** Python broad exception handler (except: or except Exception:)

- **Surfaced At:** service-layer

- **Impact:** Broad exception caught — may swallow errors. Consider using specific exception types

### Item 6

- **Source:** notification/service/app/db/init_db.py

- **Pattern:** Python specific exception handling

- **Surfaced At:** service-layer

- **Impact:** Specific exception types caught — good error handling practice

### Item 7

- **Source:** notification/service/app/api/v1/notifications.py

- **Pattern:** Python HTTP error response handling

- **Surfaced At:** service-layer

- **Impact:** Specific HTTP error responses returned to client on error conditions

### Item 8

- **Source:** notification/service/app/api/v1/notifications.py

- **Pattern:** Python specific exception handling

- **Surfaced At:** service-layer

- **Impact:** Specific exception types caught — good error handling practice

### Item 9

- **Source:** notification/library/reinvention_notifications/consumer.py

- **Pattern:** Python broad exception handler (except: or except Exception:)

- **Surfaced At:** service-layer

- **Impact:** Broad exception caught — may swallow errors. Consider using specific exception types

### Item 10

- **Source:** backend/tests/test_worklist_filters.py

- **Pattern:** Python specific exception handling

- **Surfaced At:** service-layer

- **Impact:** Specific exception types caught — good error handling practice

### Item 11

- **Source:** backend/src/app/utils/file_validation.py

- **Pattern:** Python specific exception handling

- **Surfaced At:** service-layer

- **Impact:** Specific exception types caught — good error handling practice

### Item 12

- **Source:** backend/src/app/utils/gitlab_client.py

- **Pattern:** Python specific exception handling

- **Surfaced At:** service-layer

- **Impact:** Specific exception types caught — good error handling practice

### Item 13

- **Source:** backend/src/app/utils/keycloak.py

- **Pattern:** Python specific exception handling

- **Surfaced At:** service-layer

- **Impact:** Specific exception types caught — good error handling practice

### Item 14

- **Source:** backend/src/app/utils/minio_client.py

- **Pattern:** Python specific exception handling

- **Surfaced At:** service-layer

- **Impact:** Specific exception types caught — good error handling practice

### Item 15

- **Source:** backend/src/app/services/artifact_service.py

- **Pattern:** Python HTTP error response handling

- **Surfaced At:** service-layer

- **Impact:** Specific HTTP error responses returned to client on error conditions

### Item 16

- **Source:** backend/src/app/services/artifact_service.py

- **Pattern:** Python broad exception handler (except: or except Exception:)

- **Surfaced At:** service-layer

- **Impact:** Broad exception caught — may swallow errors. Consider using specific exception types

### Item 17

- **Source:** backend/src/app/services/artifact_service.py

- **Pattern:** Python specific exception handling

- **Surfaced At:** service-layer

- **Impact:** Specific exception types caught — good error handling practice

### Item 18

- **Source:** backend/src/app/services/audit_service.py

- **Pattern:** Python broad exception handler (except: or except Exception:)

- **Surfaced At:** service-layer

- **Impact:** Broad exception caught — may swallow errors. Consider using specific exception types

### Item 19

- **Source:** backend/src/app/services/chat_service.py

- **Pattern:** Python broad exception handler (except: or except Exception:)

- **Surfaced At:** service-layer

- **Impact:** Broad exception caught — may swallow errors. Consider using specific exception types

### Item 20

- **Source:** backend/src/app/services/chat_service.py

- **Pattern:** Python specific exception handling

- **Surfaced At:** service-layer

- **Impact:** Specific exception types caught — good error handling practice

### Item 21

- **Source:** backend/src/app/services/chat_summary_service.py

- **Pattern:** Python broad exception handler (except: or except Exception:)

- **Surfaced At:** service-layer

- **Impact:** Broad exception caught — may swallow errors. Consider using specific exception types

### Item 22

- **Source:** backend/src/app/services/earlyaccess_service.py

- **Pattern:** Python broad exception handler (except: or except Exception:)

- **Surfaced At:** service-layer

- **Impact:** Broad exception caught — may swallow errors. Consider using specific exception types

### Item 23

- **Source:** backend/src/app/services/earlyaccess_service.py

- **Pattern:** Python specific exception handling

- **Surfaced At:** service-layer

- **Impact:** Specific exception types caught — good error handling practice

### Item 24

- **Source:** backend/src/app/services/files_service.py

- **Pattern:** Python specific exception handling

- **Surfaced At:** service-layer

- **Impact:** Specific exception types caught — good error handling practice

### Item 25

- **Source:** backend/src/app/services/help_support_service.py

- **Pattern:** Python specific exception handling

- **Surfaced At:** service-layer

- **Impact:** Specific exception types caught — good error handling practice

### Item 26

- **Source:** backend/src/app/services/ih_service.py

- **Pattern:** Python HTTP error response handling

- **Surfaced At:** service-layer

- **Impact:** Specific HTTP error responses returned to client on error conditions

### Item 27

- **Source:** backend/src/app/services/ih_service.py

- **Pattern:** Python specific exception handling

- **Surfaced At:** service-layer

- **Impact:** Specific exception types caught — good error handling practice

### Item 28

- **Source:** backend/src/app/services/journey_service.py

- **Pattern:** Python broad exception handler (except: or except Exception:)

- **Surfaced At:** service-layer

- **Impact:** Broad exception caught — may swallow errors. Consider using specific exception types

### Item 29

- **Source:** backend/src/app/services/journey_service.py

- **Pattern:** Python specific exception handling

- **Surfaced At:** service-layer

- **Impact:** Specific exception types caught — good error handling practice

### Item 30

- **Source:** backend/src/app/services/keycloak_admin_service.py

- **Pattern:** Python specific exception handling

- **Surfaced At:** service-layer

- **Impact:** Specific exception types caught — good error handling practice

### Item 31

- **Source:** backend/src/app/services/project_context_service.py

- **Pattern:** Python HTTP error response handling

- **Surfaced At:** service-layer

- **Impact:** Specific HTTP error responses returned to client on error conditions

### Item 32

- **Source:** backend/src/app/services/project_context_service.py

- **Pattern:** Python broad exception handler (except: or except Exception:)

- **Surfaced At:** service-layer

- **Impact:** Broad exception caught — may swallow errors. Consider using specific exception types

### Item 33

- **Source:** backend/src/app/services/project_context_service.py

- **Pattern:** Python specific exception handling

- **Surfaced At:** service-layer

- **Impact:** Specific exception types caught — good error handling practice

### Item 34

- **Source:** backend/src/app/services/project_service.py

- **Pattern:** Python broad exception handler (except: or except Exception:)

- **Surfaced At:** service-layer

- **Impact:** Broad exception caught — may swallow errors. Consider using specific exception types

### Item 35

- **Source:** backend/src/app/services/project_service.py

- **Pattern:** Python specific exception handling

- **Surfaced At:** service-layer

- **Impact:** Specific exception types caught — good error handling practice

### Item 36

- **Source:** backend/src/app/services/project_service_new.py

- **Pattern:** Python HTTP error response handling

- **Surfaced At:** service-layer

- **Impact:** Specific HTTP error responses returned to client on error conditions

### Item 37

- **Source:** backend/src/app/services/project_service_new.py

- **Pattern:** Python broad exception handler (except: or except Exception:)

- **Surfaced At:** service-layer

- **Impact:** Broad exception caught — may swallow errors. Consider using specific exception types

### Item 38

- **Source:** backend/src/app/services/project_service_new.py

- **Pattern:** Python specific exception handling

- **Surfaced At:** service-layer

- **Impact:** Specific exception types caught — good error handling practice

### Item 39

- **Source:** backend/src/app/services/reasoning_service.py

- **Pattern:** Python broad exception handler (except: or except Exception:)

- **Surfaced At:** service-layer

- **Impact:** Broad exception caught — may swallow errors. Consider using specific exception types

### Item 40

- **Source:** backend/src/app/services/tools_service.py

- **Pattern:** Python HTTP error response handling

- **Surfaced At:** service-layer

- **Impact:** Specific HTTP error responses returned to client on error conditions

## Missing Or Weak Areas

### Item 1

- **Issue:** No high-confidence runtime flows could be inferred

- **Why It Matters:** Cannot reconstruct reliable user journeys; behavioral documentation will be speculative

#### Affected Flows

- Login flow
- Notifications flow
- Search flow
- Detail View flow
- Moderation / Review flow
- List / Feed flow
- Flow from backend/src/app/helpers/streaming_event_handlers.py

- **Confidence:** high

- **Suggested Next Refinement:** Verify app.routes.ts exists and component files follow Angular naming conventions (*.component.ts, *.page.ts)

### Item 2

- **Issue:** 7 flow(s) have entry points inferred from component names, not confirmed from route config

- **Why It Matters:** These flows may reference wrong page components as entry points

#### Affected Flows

- Login flow
- Notifications flow
- Search flow
- Detail View flow
- Moderation / Review flow

- **Confidence:** medium

- **Suggested Next Refinement:** Verify each flow's route in app.routes.ts and confirm component class name matches

### Item 3

- **Issue:** 7 flow(s) could not confirm which service methods are called

- **Why It Matters:** Service interaction for these flows is inferred from service file names, not from component injection + method call evidence

#### Affected Flows

- Login flow
- Notifications flow
- Search flow
- Detail View flow
- Moderation / Review flow
- List / Feed flow

- **Confidence:** medium

- **Suggested Next Refinement:** Confirm service method names by reading component constructors and tracing this.serviceName.methodName() call sites

### Item 4

- **Issue:** 6 flows are low-confidence — two or more of route, component, and service are unconfirmed

- **Why It Matters:** These flows are largely speculative and should not be presented as factual user journeys

#### Affected Flows

- Login flow
- Notifications flow
- Search flow
- Detail View flow
- Moderation / Review flow
- List / Feed flow

- **Confidence:** medium

- **Suggested Next Refinement:** These flows should be verified manually by inspecting route config, page components, and injected services

### Item 5

- **Issue:** Backend endpoint details are unavailable — flow integration paths represent frontend service calls only

- **Why It Matters:** HTTP method and response shape are inferred from frontend service files; actual backend contract is unknown

#### Affected Flows

- Login flow
- Notifications flow
- Search flow
- Detail View flow
- Moderation / Review flow

- **Confidence:** low

- **Suggested Next Refinement:** Inspect the backend API or OpenAPI spec to validate URL paths and response contracts

## Remediation Notes

### Item 1

- **Reason:** 6 flow(s) are low-confidence — route, component, or service method could not be confirmed

#### Files To Inspect

- app.routes.ts
- src/app/*/components/

- **Issue Type:** analysis-gap

### Item 2

- **Reason:** 1 form-submit flow(s) have no confirmed service method calls — submit handlers may not be named by convention or may use inline (ngSubmit)

#### Files To Inspect

- web/src/pages/AuthLogoutPage.tsx

- **Issue Type:** missing-explicit-action

### Item 3

- **Reason:** No test files found — runtime behavior cannot be validated against test assertions or mocked service expectations

#### Files To Inspect

_No entries found._

- **Issue Type:** missing-tests

### Item 4

- **Reason:** 4 page-load/navigation flow(s) have no confirmed router.navigate() calls — post-action navigation is inferred

#### Files To Inspect

- web/src/components/NotificationCenter/NotificationCenter.tsx
- web/src/components/MonacoExplorer.tsx
- web/src/pages/AuthLogoutPage.tsx

- **Issue Type:** missing-explicit-action

## Confidence Notes

- 7 total flows inferred (0 high / 1 medium / 6 low confidence)
- Frontend repo: flows inferred from confirmed route config + backend controller chains
- Route-confirmed entry points: 0 of 7
- Service methods confirmed: 0 of 7 flows
- State transitions grouped into 7 workflow(s)
- 40 exception handling pattern(s) detected

## Llm Flow Descriptions

### Item 1

- **Name:** Flow from backend/src/app/helpers/streaming_event_handlers.py

- **Business Description:** The system processes real-time streaming events by coordinating customer journey tracking, data transmission, and tool response formatting to deliver live updates to users.

## Llm Discovered Flows

### Item 1

- **Name:** Canvas Creation and Editing Workflow

- **Trigger:** User clicks 'Create' or navigates to CanvasPage

#### Steps

- User accesses CanvasPage component
- Canvas session is initialized via useCanvasRuntimeStore
- User creates nodes via POST /api/nodes/${canvasId}
- User creates connections via POST /api/connections/${canvasId}
- User updates nodes via PUT /api/nodes/${canvasId}/${nodeId}
- Canvas is saved via PUT /api/canvas/${id}
- User can duplicate canvas via POST /api/canvas/${id}/duplicate

- **Confidence:** high

### Item 2

- **Name:** Project Management Workflow

- **Trigger:** User navigates to ProjectsPage or ProjectDetailPage

#### Steps

- User views list of projects via GET /api/canvas?page=${page}&page_size=${pageSize}
- User selects a project to view details via ProjectDetailPage
- ProjectDetailsDataView displays project information
- User can create new project via POST /api/canvas
- User can delete project via DELETE /api/canvas/${id}
- Project data is synced via useEntitySyncStore

- **Confidence:** high

### Item 3

- **Name:** Chat Session and Conversation Workflow

- **Trigger:** User initiates chat or opens chat interface

#### Steps

- Chat session is created via POST /api/chat/sessions
- useChatSessionRuntimeStore manages session state
- Conversation title is tracked via conversationTitleStore and conversationTitleByChatStore
- User sends messages triggering streaming events
- Chat content is managed via useTabContentStore
- Tab UI state is managed via useTabUiStore

- **Confidence:** high

### Item 4

- **Name:** Content Preview and Media Viewing Workflow

- **Trigger:** User clicks on content to preview or views media files

#### Steps

- Preview component is rendered based on content type
- supportVideoPreviewStore manages video preview state
- FloatingVideoPreview displays video content
- FullScreenMarkdownPreview renders markdown files
- PdfPreview displays PDF documents
- PptxPreview displays PowerPoint presentations
- PreviewMarkdown handles markdown-specific rendering

- **Confidence:** high

## Llm Middleware Insights

### Item 1

- **Source:** notification/service/app/main.py

- **Behavior:** CORS Middleware (CORSMiddleware imported but not shown configured) - Handles Cross-Origin Resource Sharing by adding appropriate headers to responses

- **Impact:** Allows or restricts cross-origin requests based on configuration. Without seeing the add_middleware call, impact depends on allowed origins, methods, and credentials settings. Affects all HTTP responses with CORS headers.

### Item 2

- **Source:** notification/service/app/main.py

- **Behavior:** Lifespan Context Manager - Manages application lifecycle events (startup/shutdown). Starts Kafka consumer worker on startup to listen for messages

- **Impact:** Blocks application startup until Kafka worker is initialized. On shutdown, stops the worker and cleans resources. Critical for message consumption pipeline - if worker fails to start, entire application startup fails. Affects request processing availability.

### Item 3

- **Source:** backend/src/app/main.py

- **Behavior:** CORS Middleware (CORSMiddleware imported) - Handles Cross-Origin Resource Sharing

- **Impact:** Processes CORS preflight requests and adds CORS headers to responses. Affects all cross-origin requests by allowing/denying based on configuration.

### Item 4

- **Source:** backend/src/app/main.py

- **Behavior:** APIKeyMiddleware (custom middleware imported) - Validates API keys from requests

- **Impact:** Intercepts requests to verify API key authentication. Likely rejects unauthorized requests before they reach route handlers. Affects request flow by potentially short-circuiting to 401/403 responses. Performance impact depends on key validation logic (set lookup vs database query).

### Item 5

- **Source:** backend/src/app/main.py

- **Behavior:** Lifespan Context Manager - Manages startup/shutdown. Initializes logging, validates DB connections, and initializes database tables

- **Impact:** Blocks application startup until database is ready and schema initialized. Startup failures prevent application from serving requests. Ensures consistent database state before accepting requests. Critical for data integrity.

## Middleware Chain

### Item 1

- **Source:** notification/service/app/main.py

- **Middleware Name:** CORSMiddleware

- **Order:** 0

- **Purpose:** CORS handling

### Item 2

- **Source:** backend/src/app/main.py

- **Middleware Name:** APIKeyMiddleware

- **Order:** 1

- **Purpose:** Middleware

### Item 3

- **Source:** backend/src/app/main.py

- **Middleware Name:** CORSMiddleware

- **Order:** 2

- **Purpose:** CORS handling

### Item 4

- **Source:** backend/src/app/main.py

- **Middleware Name:** CORSMiddleware

- **Order:** 3

- **Purpose:** CORS handling
