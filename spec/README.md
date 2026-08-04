# Specs

Authoritative architecture and migration specs for `312826_Canvas`.

These are the source of truth for what to build and when it's done. Read the
relevant spec before starting any significant migration or framework feature.

---

## Contents

| File / folder | What it covers |
|---|---|
| `sidebar-migration/` | Sidebar shell migration (S1–S5 complete, S6 pending QA) |
| `_template.md` | Blank spec template — copy this when writing a new spec |

---

## Writing a new spec

1. Copy `_template.md` to a new subfolder: `spec/<area>/<feature>-spec.md`
2. Fill in the goal, phases, key interfaces, and acceptance checklist
3. Keep the spec in the repo alongside the code — it's the source of truth, not
   a one-time planning doc
4. Update the spec as implementation decisions change; mark phases complete as
   they land

---

## Relationship to `construct-ui/docs/MIGRATION.md`

`MIGRATION.md` covers **page migrations** (moving `web/` pages into construct-ui
plugins). These specs cover **framework feature work** (building or migrating
shell capabilities) and larger architectural efforts. They complement each other.
