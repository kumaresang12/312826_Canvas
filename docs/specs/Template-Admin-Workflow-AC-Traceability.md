# Template Administration Workflow - Acceptance Criteria Traceability

## Purpose
This document converts AC1-AC21 into implementation-ready scope with clear ownership and validation points across backend, frontend, RBAC, notifications, and audit logging.

## Scope Summary
- Tenant-scoped template administration lifecycle
- Approval, rejection, disable, pending-removal, and re-enable flows
- Creator and admin responsibilities by visibility (public/private)
- In-app and email notifications
- Immutable audit trail
- No regression impact to journeys instantiated from templates

## Canonical Status Model
- Pending Approval
- Published
- Pending Removal
- Disabled
- Rejected

## Actor Model
- Tenant Content Admin: full administration actions
- Creator: owns private/public template actions within constraints
- Unauthorized User: blocked from admin view and admin actions

## Data and Domain Requirements
- Tenant-isolated template query model
- Configurable tenant reason catalogs:
  - rejection_reasons
  - disable_reasons
- Request metadata persisted for every state transition:
  - action_type
  - actor_id
  - actor_role
  - timestamp_utc
  - template_id
  - template_name
  - selected_reasons[] (if applicable)
  - comment (if applicable)
  - previous_status
  - new_status

## Implementation Breakdown by Capability

### 1) Unified Administration View
- ACs: AC1, AC15, AC21
- Backend:
  - tenant-scoped listing endpoint with status filter and archive filter
  - strict server-side tenant predicate (never client-filter only)
- Frontend:
  - single admin page with status tabs/filters and archive section
  - template detail panel navigation
- Security:
  - Tenant Content Admin RBAC enforcement at route and API level
- Tests:
  - cross-tenant leakage tests
  - unauthorized route/API access denial tests

### 2) Template Detail Inspection
- ACs: AC3
- Backend:
  - detail endpoint returns full template metadata and latest pending request context
- Frontend:
  - detail drawer/page with journey structure, activities, agent/MCP mappings
- Tests:
  - complete field rendering assertions

### 3) Pending Approval Review Lifecycle
- ACs: AC2, AC4, AC5, AC14
- Backend:
  - approve pending template (optional comment)
  - reject pending template (mandatory reasons + comment)
  - version continuity for resubmission on same template record
- Frontend:
  - approval modal
  - rejection modal with required validations
  - rejected badge and reason/comment visibility in creator private library
- Notifications:
  - admin new pending approval notification (in-app + email)
  - creator approval/rejection notification (in-app + email)
- Audit:
  - immutable events for submit, approve, reject, resubmit
- Tests:
  - hard validation tests for mandatory rejection fields
  - resubmission creates new version and preserves template identity

### 4) Disable/Removal Lifecycle (Public and Private)
- ACs: AC6, AC7, AC8, AC9, AC10, AC11, AC12, AC13, AC20
- Backend:
  - admin disable published (required reasons + comment)
  - creator request disable published -> Pending Removal
  - creator withdraw pending removal -> Published
  - admin approve pending removal -> Disabled
  - admin reject pending removal -> Published
  - creator disable private -> Disabled (no admin approval)
  - creator re-enable own private disabled -> Published/private-active
  - admin re-enable disabled -> Published
  - guarantee existing journey instances remain unaffected
- Frontend:
  - action availability by role + template visibility
  - pending removal indicator in shared library
  - archive view with reason/comment/timestamp
- Notifications:
  - creator informed for all admin outcomes
  - request submission confirmations where applicable
- Audit:
  - all transitions and comments/reasons captured
- Tests:
  - state machine transition matrix tests
  - no-impact regression tests for existing journeys from disabled/rejected/pending templates

### 5) Configurable Reason Lists
- ACs: AC16
- Backend:
  - tenant reason-list configuration endpoints/storage
  - action blocking when required reason list not configured
- Frontend:
  - dynamic reason options loaded from tenant config
  - clear user prompt if missing configuration
- Tests:
  - configuration absence blocks action
  - no hardcoded reason fallback

### 6) Notification and Audit Guarantees
- ACs: AC17, AC18, AC19
- Backend:
  - emit in-app notifications synchronously with action completion
  - queue email notification with non-blocking failure handling
  - immutable audit ledger write on every confirmed action
- Observability:
  - structured logs for email delivery failure
- Tests:
  - in-app notification present even when email send fails
  - audit event completeness and immutability checks

## AC-to-Capability Matrix
| AC | Capability | Status Transition | Mandatory Inputs | Notifications | Audit |
|---|---|---|---|---|---|
| AC1 | Unified admin view | N/A | N/A | N/A | Access logged |
| AC2 | Pending approval alert | Draft/Submit -> Pending Approval | N/A | Admin in-app + email | submit event |
| AC3 | Template details view | N/A | N/A | N/A | view optional |
| AC4 | Approve pending | Pending Approval -> Published | comment optional | Creator in-app + email | approve event |
| AC5 | Reject pending | Pending Approval -> Rejected | reasons + comment required | Creator in-app + email | reject event |
| AC6 | Admin disable published | Published -> Disabled | reasons + comment required | Creator in-app + email | disable event |
| AC7 | Creator disable request public | Published -> Pending Removal | reasons + comment required | creator confirmation | request event |
| AC8 | Withdraw disable request | Pending Removal -> Published | none | optional admin notice | withdraw event |
| AC9 | Admin approve disable request | Pending Removal -> Disabled | comment optional | Creator in-app + email | approve-disable event |
| AC10 | Admin reject disable request | Pending Removal -> Published | reasons + comment required | Creator in-app + email | reject-disable event |
| AC11 | Creator disable private | Published(private) -> Disabled | none | optional | disable event |
| AC12 | Creator re-enable private | Disabled(private) -> Published/private-active | none | optional | re-enable event |
| AC13 | Admin re-enable disabled | Disabled -> Published | comment optional | Creator in-app + email | re-enable event |
| AC14 | Rejected retained/resubmit | Rejected visible, resubmit creates new version | revision payload | submit notice flow | resubmit event |
| AC15 | Archive access | N/A | N/A | N/A | access logged |
| AC16 | Configurable reason lists | N/A | tenant-configured lists | N/A | config events |
| AC17 | In-app notification | any confirmed action | template/status/(reason/comment) | in-app immediate | notification event |
| AC18 | Email notification | any confirmed action | same as AC17 | email non-blocking | email outcome log |
| AC19 | Immutable audit | any confirmed action | full context | N/A | immutable ledger |
| AC20 | Existing journeys unaffected | template status changes only | N/A | N/A | validation evidence |
| AC21 | Unauthorized prevention | N/A | N/A | N/A | denied access event |

## API Surface (Recommended)
- GET /v1/template-admin/templates?status=&archive=&q=&page=&limit=
- GET /v1/template-admin/templates/{template_id}
- POST /v1/template-admin/templates/{template_id}/approve
- POST /v1/template-admin/templates/{template_id}/reject
- POST /v1/template-admin/templates/{template_id}/disable
- POST /v1/template-admin/templates/{template_id}/request-disable
- POST /v1/template-admin/templates/{template_id}/withdraw-disable-request
- POST /v1/template-admin/templates/{template_id}/approve-disable-request
- POST /v1/template-admin/templates/{template_id}/reject-disable-request
- POST /v1/template-admin/templates/{template_id}/re-enable
- GET /v1/template-admin/reason-catalogs
- PUT /v1/template-admin/reason-catalogs

## Validation Rules (Normative)
- Reject pending template: reasons[] non-empty and comment non-empty
- Disable public template (admin/creator request): reasons[] non-empty and comment non-empty
- Reject disable request: reasons[] non-empty and comment non-empty
- If required reason catalog missing: block action with actionable configuration message

## Non-Functional Requirements
- Security:
  - server-side tenant enforcement on every query/mutation
  - role-based authorization checks on every admin mutation endpoint
- Accessibility:
  - all action modals keyboard-navigable with visible focus and error messaging
- Reliability:
  - notification send failures do not roll back state transition/audit event
- Performance:
  - list APIs paginated and index-backed by tenant_id + status + updated_at

## Test Plan (Minimum)
- Unit tests:
  - state transition guard rules
  - validation for mandatory reasons/comments
  - reason-catalog missing behavior
- Integration tests:
  - API authorization and tenant isolation
  - notification fan-out and email failure tolerance
  - immutable audit event generation
- E2E tests:
  - admin approve/reject
  - creator disable request/withdraw
  - admin approve/reject disable request
  - archive and re-enable flows
  - unauthorized access prevention

## Delivery Sequencing
1. Backend status machine + validations + audit model
2. Reason-catalog configuration and enforcement
3. Admin unified UI and detail view
4. Creator flows for request/withdraw/private disable/re-enable
5. Notifications (in-app then email) and resilience behavior
6. End-to-end regression and tenant isolation hardening

## Done Definition
- All AC1-AC21 mapped to implemented endpoint(s), UI behavior, and automated test(s)
- No cross-tenant data leakage in list/detail/mutation paths
- Audit events present and immutable for all covered actions
- Existing journeys verified unaffected after template status transitions
