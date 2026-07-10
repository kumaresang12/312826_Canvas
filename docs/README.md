# Canvas Documentation

This folder contains all project documentation including requirements, epics, and user stories.

## 📁 Folder Structure

```text
docs/
├── README.md                    # This file
├── requirements/                # Requirement documents
│   ├── README.md               # Requirements overview
│   ├── functional/             # Functional requirements
│   └── non-functional/         # Non-functional requirements
├── epics/                       # Epic documents
│   ├── README.md               # Epics overview
│   └── EPIC-001-*.md           # Individual epics
├── stories/                     # User stories
    ├── README.md               # Stories overview
    └── STORY-001-*.md          # Individual stories
└── technical/                   # Technical runbooks and architecture notes
    └── HELP_SUPPORT_STORAGE_SETUP.md  # Help bucket setup and validation
```

## 📋 Document Templates

### Requirement Document

See `requirements/README.md` for the requirement template.

### Epic Document

See `epics/README.md` for the epic template.

### User Story Document

See `stories/README.md` for the story template.

### Technical Runbook

For Help & Support manual bucket setup and population steps, see:
`technical/HELP_SUPPORT_STORAGE_SETUP.md`

For playground tabs architecture, branch comparison, and shell integration plan, see:
`technical/PLAYGROUND-TABS-INTEGRATION-FINDINGS.md`

For playground tabs runtime E2E flow (legacy Canvas docTabs), see:
`playground-tabs-e2e-flow.md` (or plain-text `playground-tabs-e2e-flow.txt`)

## 🔗 Linking Convention

- **Epic ID Format**: `EPIC-XXX` (e.g., EPIC-001)
- **Story ID Format**: `STORY-XXX` (e.g., STORY-001)
- **Requirement ID Format**: `REQ-XXX` (e.g., REQ-001)

Stories should reference their parent epic:

```markdown
**Epic**: [EPIC-001](../epics/EPIC-001-canvas-core.md)
```

## ✅ Status Labels

| Status | Description |
| ------ | ----------- |
| `Draft` | Initial version, under review |
| `Approved` | Approved by stakeholders |
| `In Progress` | Currently being implemented |
| `Done` | Completed and verified |
| `Deprecated` | No longer relevant |

