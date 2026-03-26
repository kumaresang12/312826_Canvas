# Canvas User Stories

This folder contains all user story documents for the Canvas project, derived from the [Canvas Epics](../epics/).

---

## ???? Stories Index ??? EPIC-001: Canvas Authoring

### Canvas Creation

| ID | Title | Status | Points | Priority | Sprint |
|----|-------|--------|--------|----------|--------|
| [STORY-001](./STORY-001-create-canvas.md) | Create new canvas with title | Draft | 3 | P0 | Sprint 2 |
| STORY-002 | Add tags when creating a canvas | Draft | 2 | P1 | Sprint 2 |
| STORY-003 | Enforce classification on canvas creation | Draft | 5 | P0 | Sprint 2 |
| STORY-004 | Enforce region selection on canvas creation | Draft | 3 | P0 | Sprint 2 |
| STORY-005 | Generate audit event on canvas.created | Draft | 2 | P0 | Sprint 2 |

### Block Editing

| ID | Title | Status | Points | Priority | Sprint |
|----|-------|--------|--------|----------|--------|
| [STORY-006](./STORY-006-add-text-block.md) | Add text/markdown block | Draft | 3 | P0 | Sprint 2 |
| STORY-007 | Add code block with syntax highlighting | Draft | 5 | P0 | Sprint 2 |
| STORY-008 | Add table block | Draft | 8 | P1 | Sprint 3 |
| STORY-009 | Add reference block (links to assets) | Draft | 5 | P1 | Sprint 3 |
| STORY-010 | Reorder blocks via drag-and-drop | Draft | 5 | P1 | Sprint 3 |
| STORY-011 | Delete a block | Draft | 2 | P0 | Sprint 2 |
| STORY-012 | Maintain stable block IDs across edits | Draft | 5 | P0 | Sprint 2 |

### Version History

| ID | Title | Status | Points | Priority | Sprint |
|----|-------|--------|--------|----------|--------|
| [STORY-013](./STORY-013-view-version-history.md) | View version history of a canvas | Draft | 3 | P0 | Sprint 3 |
| STORY-014 | See who made each version | Draft | 2 | P0 | Sprint 3 |
| STORY-015 | See what changed between versions | Draft | 8 | P1 | Sprint 3 |
| STORY-016 | Auto-save versions periodically | Draft | 5 | P0 | Sprint 3 |
| STORY-017 | Never delete version history | Draft | 2 | P0 | Sprint 2 |

### Version Restore

| ID | Title | Status | Points | Priority | Sprint |
|----|-------|--------|--------|----------|--------|
| [STORY-018](./STORY-018-restore-version.md) | Restore canvas to previous version | Draft | 5 | P0 | Sprint 3 |
| STORY-019 | Restore creates new head version | Draft | 3 | P0 | Sprint 3 |
| STORY-020 | Audit canvas.restored events | Draft | 2 | P0 | Sprint 3 |
| STORY-021 | Preview version before restoring | Draft | 5 | P1 | Sprint 3 |

### Concurrency Control

| ID | Title | Status | Points | Priority | Sprint |
|----|-------|--------|--------|----------|--------|
| STORY-022 | Use If-Match/ETag for optimistic concurrency | Draft | 5 | P0 | Sprint 2 |
| STORY-023 | Show conflict error if someone else edited | Draft | 3 | P0 | Sprint 2 |
| STORY-024 | Provide guidance on conflict resolution | Draft | 5 | P1 | Sprint 3 |

---

## ???? Story Point Summary

| Category | Total Points | P0 Points | P1 Points |
|----------|--------------|-----------|-----------|
| Canvas Creation | 15 | 13 | 2 |
| Block Editing | 33 | 15 | 18 |
| Version History | 20 | 12 | 8 |
| Version Restore | 15 | 10 | 5 |
| Concurrency Control | 13 | 8 | 5 |
| **TOTAL** | **96** | **58** | **38** |

---

## ???? User Story Template

Use this template when creating new stories:

```markdown
# STORY-XXX: [Story Title]

> **Story ID**: STORY-XXX  
> **Epic**: [EPIC-XXX](../epics/EPIC-XXX-*.md)  
> **Status**: Draft / Ready / In Progress / Done  
> **Priority**: P0 / P1 / P2  
> **Story Points**: X  
> **Assignee**: TBD  
> **Sprint**: Sprint X

---

## 1. User Story

**As a** [type of user],  
**I want** [some goal/desire],  
**So that** [benefit/value].

---

## 2. Description

[Additional context and details about the story]

---

## 3. Acceptance Criteria

### AC-1: [Criterion Title]

\`\`\`gherkin
Given [initial context]
When [action taken]
Then [expected outcome]
\`\`\`

---

## 4. Technical Tasks

| Task | Description | Est. Hours |
|------|-------------|------------|
| T1 | [Description] | X |

---

## 5. API Specification

[Request/response examples]

---

## 6. Database Operations

[SQL queries, schema changes]

---

## 7. Service Implementation

[Code snippets for key logic]

---

## 8. Frontend Implementation

[React components, hooks]

---

## 9. Test Cases

[Unit and integration tests]

---

## 10. Dependencies

| Dependency | Type | Story |
|------------|------|-------|
| STORY-XXX | Required/Blocking | [Description] |

---

## 11. Notes & Considerations

[Edge cases, performance notes, security]

---

*End of Story*
```

---

## ??????? Story Status Labels

| Status | Description |
|--------|-------------|
| `Draft` | Initial version, needs review |
| `Ready` | Approved and ready for development |
| `In Progress` | Currently being implemented |
| `In Review` | Code complete, under review |
| `Done` | Completed and verified |
| `Blocked` | Cannot proceed due to dependency |

---

## ???? Priority Guide

| Priority | Description | SLA |
|----------|-------------|-----|
| **P0** | Critical for MVP, must complete | This sprint |
| **P1** | Important but not blocking | Next sprint |
| **P2** | Nice to have | Backlog |

---

## ???? Story Point Guide

| Points | Complexity | Typical Duration | Example |
|--------|------------|------------------|---------|
| **1** | Trivial | Few hours | Fix typo, update copy |
| **2** | Simple | Half day | Add validation, minor UI change |
| **3** | Small | 1 day | Simple API endpoint, basic component |
| **5** | Medium | 2-3 days | Feature with database changes |
| **8** | Large | 1 week | Complex feature, multiple components |
| **13** | Very Large | Consider splitting | Major feature, architectural change |

---

## ???? Related Documents

- [EPIC-001 - Canvas Authoring](../epics/EPIC-001-canvas-authoring.md)
- [EPIC-002 - Collaboration](../epics/EPIC-002-collaboration.md)
- [EPIC-003 - Safe AI Actions](../epics/EPIC-003-safe-ai-actions.md)
- [Product Requirements Document](../requirements/functional/prd.md)

---

## ???? Sprint Allocation

### Sprint 2 ??? Foundation
- STORY-001: Create canvas
- STORY-003: Classification enforcement
- STORY-004: Region enforcement
- STORY-005: Audit event
- STORY-006: Text block
- STORY-011: Delete block
- STORY-012: Stable block IDs
- STORY-022: OCC with ETag
- STORY-023: Conflict errors

### Sprint 3 ??? History & Blocks
- STORY-007: Code block
- STORY-008: Table block
- STORY-009: Reference block
- STORY-010: Block reorder
- STORY-013: Version history
- STORY-014: Version authors
- STORY-016: Auto-save
- STORY-018: Restore version
- STORY-019: Restore semantics
- STORY-020: Restore audit

### Sprint 4 ??? Polish
- STORY-002: Tags
- STORY-015: Version diff
- STORY-021: Version preview
- STORY-024: Conflict guidance
- Integration testing

---

*Last Updated: January 2026*
