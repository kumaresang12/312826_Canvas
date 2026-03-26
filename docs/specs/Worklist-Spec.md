<!--
Copyright ?? 2025 Accenture. All rights reserved.
Author: chitresh.goyal
Description: Full specification for Worklist (tasks assigned to user across projects).
-->

# Worklist ??? Full Specification

This document defines endpoints, payloads, responses, and schema for the
Worklist feature (see [Worklist.md](../../Worklist.md) for user stories and
acceptance criteria). Several details (task assignment source, task???step
mapping, backend schema) are still **TBD** and called out in ??10 and ??11.

**JIRA:** [RIAI-2103](https://acn-reinvention-ai.atlassian.net/browse/RIAI-2103)
?? [RIAI-2419](https://acn-reinvention-ai.atlassian.net/browse/RIAI-2419) ??
[RIAI-2420](https://acn-reinvention-ai.atlassian.net/browse/RIAI-2420)

---

## 1. Endpoints

| Method  | Path                 | Description                                                                 |
| ------- | -------------------- | --------------------------------------------------------------------------- |
| **GET** | `/v1/worklist/tasks` | List tasks assigned to the current user. Supports search, filter, and sort. |

- **Auth:** All endpoints require `Authorization: Bearer <token>`; `tenant_id`
  and `user_id` are derived from the token.
- **Scope:** Only tasks assigned to the current user are returned.

**TBD:** Whether a separate endpoint is needed for ???task context??? (e.g. for
navigation) or the list item payload is sufficient.

---

## 2. Payloads

### GET `/v1/worklist/tasks`

No request body. Query parameters:

| Parameter    | Type   | Required | Description                                                               |
| ------------ | ------ | -------- | ------------------------------------------------------------------------- |
| `q`          | string | No       | Search: task name and/or project name. Results update as user types.      |
| `status`     | string | No       | Filter by status: `pending`, `in_progress`, `completed`. Multiple TBD.    |
| `project_id` | UUID   | No       | Filter by project. Multi-select (multiple IDs) TBD.                       |
| `task_type`  | string | No       | Filter by task type: e.g. `review`, `approval`, `input_required`.         |
| `priority`   | string | No       | Filter by priority: `low`, `medium`, `high`.                              |
| `sort`       | string | No       | Sort order. Figma: ???Newest First??? / ???Oldest First???. Values TBD (see ??10). |

- Multiple filters can be applied at once.
- **TBD:** Pagination (`limit`, `offset` or cursor); multi-value filters (e.g.
  comma-separated).

---

## 3. Responses

### GET `/v1/worklist/tasks`

- **200 OK** ??? List of tasks assigned to the current user.

Body:

```json
{
  "tasks": [
    {
      "task_id": "550e8400-e29b-41d4-a716-446655440000",
      "title": "Complete client landscape analysis",
      "step_name": "Research & Insight",
      "step_id": "660e8400-e29b-41d4-a716-446655440001",
      "project_id": "770e8400-e29b-41d4-a716-446655440002",
      "project_name": "Technology Reinvention",
      "client_name": "SAPS/4HANA Transition",
      "journey_id": "880e8400-e29b-41d4-a716-446655440003",
      "journey_name": "Strategy & Planning",
      "phase_name": "Discovery",
      "task_type": "review",
      "status": "in_progress",
      "priority": "high",
      "due_date": "2025-03-18",
      "assigned_at": "2025-03-15T10:00:00Z",
      "description": "Optional task or step description."
    }
  ]
}
```

| Path                   | Type     | Description                                                                |
| ---------------------- | -------- | -------------------------------------------------------------------------- |
| `tasks`                | array    | List of task items. Empty array when no tasks.                             |
| `tasks[].task_id`      | string   | Unique task identifier.                                                    |
| `tasks[].title`        | string   | Task name / title.                                                         |
| `tasks[].step_name`    | string   | Display name of the journey step.                                          |
| `tasks[].step_id`      | string   | Journey step ID (for navigation and chat scope).                           |
| `tasks[].project_id`   | UUID     | Project this task belongs to.                                              |
| `tasks[].project_name` | string   | Project display name.                                                      |
| `tasks[].client_name`  | string   | Client/customer or initiative name (Figma: ???Client??? column). TBD: see ??10. |
| `tasks[].journey_id`   | string   | Journey (workflow) ID. **TBD** if same as project or separate.             |
| `tasks[].journey_name` | string   | Journey/phase display name (e.g. "Strategy & Planning").                   |
| `tasks[].phase_name`   | string   | Phase name within the journey.                                             |
| `tasks[].task_type`    | string   | e.g. `review`, `approval`, `input_required`. Enum TBD.                     |
| `tasks[].status`       | string   | `pending`, `in_progress`, `completed`.                                     |
| `tasks[].priority`     | string   | `low`, `medium`, `high`.                                                   |
| `tasks[].due_date`     | date     | Due date (ISO 8601 date). Optional.                                        |
| `tasks[].assigned_at`  | datetime | When the task was assigned. Optional.                                      |
| `tasks[].description`  | string   | Optional task or step description.                                         |

**Empty state:** When there are no tasks (or no tasks match filters), return
`"tasks": []`. Frontend shows an empty state message per RIAI-2103.

### Error responses (all endpoints)

- **401** ??? Missing or invalid token.
- **500** ??? Server error.

---

## 4. Schema ??? Data source (TBD)

The following are **not yet defined** and depend on where task assignments live:

- **Source of tasks:** Temporal workflow tasks, a dedicated `user_task` (or
  similar) table, or an external worklist service.
- **Table(s):** If backend owns assignments, a table such as `user_task` with
  `tenant_id`, `user_id`, `task_id`, `project_id`, `step_id`, `status`,
  `priority`, `due_date`, `assigned_at`, etc. Normalization (task definition vs
  assignment) is TBD.
- **Task???step mapping:** How a ???task??? is linked to a journey step (e.g. by
  `step_id` or workflow activity id). Same for project/journey.

This section will be updated once the assignment source and schema are decided.

---

## 5. Pydantic models (reference)

### GET worklist ??? list item models

```python
from datetime import date, datetime
from uuid import UUID

class WorklistTaskItem(BaseModel):
    task_id: str
    title: str
    step_name: str
    step_id: str
    project_id: UUID
    project_name: str
    client_name: str | None = None  # TBD: same as project or separate; see ??10
    journey_id: str
    journey_name: str
    phase_name: str
    task_type: str  # e.g. "review", "approval", "input_required"
    status: Literal["pending", "in_progress", "completed"]
    priority: Literal["low", "medium", "high"]
    due_date: date | None = None
    assigned_at: datetime | None = None
    description: str | None = None

class WorklistTasksResponse(BaseModel):
    tasks: list[WorklistTaskItem]
```

---

## 6. Implementation checklist

1. **Data source:** Decide where task assignments come from (Temporal, DB,
   external); define schema if backend-owned.
2. **API:** Implement `GET /v1/worklist/tasks` with query params for search,
   filter, sort; return shape per ??3.
3. **Auth:** Use existing auth dependency; scope results to `tenant_id` +
   `user_id`.
4. **Frontend (RIAI-2103):** Worklist page from left nav (???My Worklist???); render
   list from API; empty state when `tasks.length === 0`.
5. **Frontend (RIAI-2419):** Search box (bind to `q`), project multi-select,
   filter overlay (task type, status), sort dropdown; refetch when params
   change.
6. **Frontend (RIAI-2420):** On task click (or row arrow), navigate to project
   with step selected; highlight step; open chat scoped to step (routes and
   state TBD).
7. **Bookmark (Figma):** If row bookmark = Mark as Favorite for tasks, align
   with Favorites spec once confirmed (see ??10).

---

## 7. Validation against user stories

This section maps each user story and acceptance criteria in
[Worklist.md](../../Worklist.md) to the spec to ensure nothing is missed.

### Story 1: Access Worklist Page (RIAI-2103)

| Requirement                       | Covered by                                       | Notes |
| --------------------------------- | ------------------------------------------------ | ----- |
| Worklist from left navigation     | Frontend + route (e.g. `/worklist`).             | ???     |
| Only current user's tasks         | GET scoped by `user_id` from token.              | ???     |
| Tasks from multiple projects      | Response includes `project_id` / `project_name`. | ???     |
| Task name, project, journey, type | List item fields in ??3.                          | ???     |
| Empty state when no tasks         | Return `tasks: []`; frontend shows message.      | ???     |

### Story 2: Filter and Sort Tasks in Worklist (RIAI-2419)

| Requirement                              | Covered by                   | Notes |
| ---------------------------------------- | ---------------------------- | ----- |
| Search by task name, project             | Query param `q` (??2).        | ???     |
| Dynamic search                           | Client or server; impl TBD.  | ???     |
| Filters: status, project, type, priority | Query params ??2.             | ???     |
| Multiple filters at once                 | All query params combinable. | ???     |
| Sort: due date, recently assigned        | `sort` param ??2.             | ???     |
| Default sort earliest first              | Default TBD (see ??10).       | ???     |
| List updates after filter/sort           | New request with new params. | ???     |

### Story 3: Act on Assigned Task from Worklist Page (RIAI-2420)

| Requirement                       | Covered by                              | Notes |
| --------------------------------- | --------------------------------------- | ----- |
| Click task ??? correct project      | Navigate using `project_id` (??8).       | ???     |
| Correct journey and stage         | Use `journey_id` / phase from item.     | ???     |
| Step requiring action highlighted | Use `step_id` to select step.           | ???     |
| Task context/metadata visible     | List item + existing project/step APIs. | ???     |
| Chat panel scoped to step         | Open chat with step context.            | ???     |

### Summary of spec completeness

- **Backend API:** Single GET endpoint for list; query params for search,
  filter, sort. No task context endpoint unless product requires it.
- **Backend behavior:** Data source and schema TBD; auth and scope specified.
- **Required for full AC:** List response shape (??3), navigation fields
  (`project_id`, `step_id`, `journey_id`) for ???act on task???; filter/sort params
  per Figma.
- **Frontend (out of scope of this spec):** ???My Worklist??? page, table/card view,
  filter overlay, sort dropdown, row bookmark, empty state copy, navigation to
  project+step using existing routes.
- **Open points:** See ??10 (Doubts for product team) and ??11 (Open questions).

---

## 8. Navigation context (Act on Task ??? RIAI-2420)

When the user **clicks a task** (or the row arrow) in the Worklist:

1. **Navigate to project:** Use `project_id` (e.g. open project route).
2. **Load journey and stage:** Use `journey_id` / project???s journey so that the
   correct journey and stage (phase) are displayed.
3. **Highlight step:** Use `step_id` to select and highlight the step requiring
   action.
4. **Chat scoped to step:** Open the chat panel scoped to the step context so
   conversation history for that task is visible.

All of the above can be driven from the list item fields (`project_id`,
`step_id`, `journey_id`, etc.). No separate ???task context??? endpoint is required
unless product decides otherwise.

**TBD:** Exact route/query params for ???open project with step selected??? (e.g.
`/projects/{project_id}?step={step_id}` or similar).

---

## 9. Design alignment (Figma ??? My Worklist)

The following is aligned with the provided Figma designs; any mismatches are in
??10.

- **Page:** Title ???My Worklist???, subtitle ???Tasks assigned to you across all
  projects???.
- **Search:** Placeholder ???Search projects or clients?????? (see ??10 on ???clients???).
- **Project filter:** ???Select Projects??? dropdown with **multi-select**
  checkboxes (e.g. All Project, Cloud Cost Reduction, Project 3???6), ???Clear All???
  and ???Apply(n)???.
- **Filter overlay:** ???Filters??? panel with Task type (All, Review, Approval,
  Input Required) and Status (All, Completed, In Progress, Pause, Yet to start);
  ???Clear All??? and ???Apply(n)???.
- **Sort:** ???Sort by??? dropdown: **Newest First**, **Oldest First** (clarify: by
  assigned_at, due_date, or updated_at ??? see ??10).
- **Table columns:** (1) Project Title (task title + icon), (2) Steps/Tasks
  (phase/task e.g. ???Testing Phase / QA Analysis???), (3) **Client** (e.g.
  ???SAPS/4HANA Transition???), (4) Task Type (Review / Approval / Input Required +
  colored dot), (5) Status (pill), (6) Bookmark/favorite icon. On row hover,
  show arrow icon to open task.
- **Card view:** Alternate card layout (grid of task cards). Same API; view is
  UI-only.
- **Task type colors (UI):** Review (yellow/purple), Approval (red/purple),
  Input Required (red/blue/orange) ??? exact mapping TBD in UI.
- **Status colors (UI):** In progress (blue), Completed (green), Pending (grey),
  plus Pause / Yet to start in filters.
- **Bookmark:** Each row has a bookmark icon ??? confirm if same as ???Mark as
  Favorite??? (Favorites spec) for worklist tasks (??10).

---

## 10. Doubts for product team

Use these with product/design to close gaps before or during implementation.

### Data and semantics

1. **???Client??? vs ???Project???** ??? Figma has a **Client** column (e.g. ???SAPS/4HANA
   Transition???). Is ???Client??? the same as project/customer name, or a separate
   entity? Do we need a distinct `client_name` (or `client_id`) in the API?
2. **Column label ???Project Title???** ??? In Figma, the first column is labeled
   ???Project Title??? but shows task names. Should the label be ???Task Title??? /
   ???Task Name????
3. **Sort: ???Newest First??? / ???Oldest First???** ??? By **assigned_at**, **due_date**,
   or **last_updated**?
4. **Status values** ??? Figma filter shows **Pause** and **Yet to start**. Should
   the API support `pause` and `yet_to_start`, or map ???Yet to start??? to
   `pending`? Confirm canonical list.
5. **Priority in the UI** ??? Stories mention filter by priority; Figma table has
   no Priority column. Filter-only, or add column later?

### UX and behavior

6. **Bookmark on worklist rows** ??? Is the row bookmark the same as **Mark as
   Favorite** (worklist tasks can be favorited)? If yes, align with Favorites
   spec.
7. **Card view** ??? First-release requirement or later enhancement?
8. **Multi-select filters** ??? Confirm API accepts multiple task types and
   multiple statuses (e.g. `task_type=review,approval`,
   `status=in_progress,pending`).

### Technical

9. **Task assignment source** ??? Where do assigned tasks come from (Temporal, new
   table, external service)?
10. **???Open task??? route** ??? Exact URL/query for ???open project with this step
    selected??? (e.g. `/projects/{id}?step={step_id}`).

---

## 11. Open questions / TBD (technical)

- Where do task assignments originate (Temporal, new table, external API)?
- Exact `task_type` and `status` enums (see ??10 for product questions).
- Pagination for worklist (limit/offset or cursor).
- Whether a dedicated ???task context??? or ???task detail??? endpoint is needed for
  RIAI-2420.
