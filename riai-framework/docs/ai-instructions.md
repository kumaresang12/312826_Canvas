# AI Instructions — System & Maintenance

How we tell AI assistants (GitHub Copilot, Claude, Cursor, …) how to build on Canvas,
and — critically — **how we keep those instructions from going stale**.

## Why this exists

AI accelerates UI work but reliably makes the same mistakes if left unguided: 1,000–3,000
line "god components" (see legacy `web/src/components/Canvas.tsx`), reinventing components
the library already has, hardcoded colours, importing across the dependency seam, breaking
the BFF auth model. Written instructions fix this **only if they stay accurate** — stale
rules are worse than none (they get followed *and* mislead).

## The files (single source of truth + thin pointers)

| File | Read by | Role |
|---|---|---|
| `AGENTS.md` | Claude, Cursor, most agents | **Source of truth** — architecture, Dependency Law, auth, plugin contract, styling, testing |
| `.github/copilot-instructions.md` | GitHub Copilot (auto, repo-wide) | Thin pointer to `AGENTS.md` + the always-on rules |
| `.github/instructions/*.instructions.md` | GitHub Copilot (auto, **path-scoped** via `applyTo`) | Topic rules — e.g. `ui.instructions.md` applies to `*.tsx`/`*.css` |
| `.github/prompts/*.prompt.md` | Copilot (on demand) | Reusable task prompts |

**Rule of one:** a fact lives in exactly one file. Copilot's files *point to* `AGENTS.md`
rather than restate it, so there's nothing to keep in sync. Topic instruction files
(`ui.instructions.md`) own their niche and don't duplicate `AGENTS.md`.

## How new apps get them

`canvas new workspace` / `canvas new app` seed each app with:
- a short app-level `AGENTS.md` + `.github/copilot-instructions.md` (point at the app and
  at the bundled `canvas/AGENTS.md`), and
- a copy of `.github/instructions/` (the universal UI rules) — workspace flow.

So a module team gets the guardrails the moment they scaffold. These are **seeded copies**;
see "Drift in scaffolded copies" below.

---

## Anti-staleness — the strategy

Five layers, strongest first. **Prefer mechanisms that fail loudly over prose nobody re-reads.**

### 1. Enforce in code, not just prose (most durable)
Rules a machine checks never go stale. Where a rule *can* be executable, make it so:
- **Already enforced:** the Dependency Law (`tests/architecture/dependency-rules.test.ts`)
  and the plugin contract (`plugin-contract.test.ts`) — CI fails on violation.
- **Recommended next:** add ESLint with `max-lines` (~250) + `max-lines-per-function`
  (~80) + `complexity` as **warnings**, and a `no-restricted-imports` rule banning
  `@riai/canvas-shell` from plugins. This catches the "god component" and seam mistakes at the
  keystroke, independent of whether anyone read the instructions. (Known large file to
  refactor first: `packages/shell/src/components/DevPanel/DevPanel.tsx`.)
- The prose instruction then just *explains* the enforced rule — they reinforce, not carry, it.

### 2. Freshness signals + a CI check
- Each `*.instructions.md` carries frontmatter: `owner` and `lastReviewed: YYYY-MM-DD`.
- A CI/test check (see `tests/architecture/ai-instructions.test.ts`) asserts the files
  exist and have that frontmatter, and **warns when `lastReviewed` is older than 90 days**
  — turning "is this stale?" into a visible, recurring signal instead of a guess.
- A link/anchor check (or `docs`-lint) catches instructions that reference files,
  symbols, or paths that no longer exist.

### 3. Ownership + cadence
- A named **owner/DRI** (frontmatter `owner`) is accountable for each instruction file.
- **Quarterly review** (calendar) + **trigger-based review** whenever: a core pattern
  changes (auth, tokens, layout API), a package is renamed, or a rule is added/removed.
- Reviewing = re-read against the current code, bump `lastReviewed`, delete dead rules.

### 4. A tight feedback loop ("see a mistake → add a rule")
The instructions only improve if lessons get captured:
- When a reviewer catches an AI making a mistake the rules didn't cover, the fix includes
  **adding/clarifying a rule** in the same PR — not just fixing the code.
- The PR template prompts: *"Did this change a pattern AI should follow? Update
  `AGENTS.md` / `*.instructions.md`."*
- Keep entries short and imperative; prune as aggressively as you add (long files get ignored
  by humans and models alike).

### 5. Drift in scaffolded copies
Apps get **copies** of the instructions at creation, which can drift from the framework's
canonical versions. Mitigations:
- Seeded files carry a header noting they were generated from Canvas and that the canonical
  versions live in `canvas/.github/` (workspace) — re-sync by re-copying.
- The UI rules are deliberately **universal and stable**, so they change rarely.
- Future: a `canvas sync-instructions` CLI command (and/or a CI check that diffs an app's
  copy against the framework's and warns on drift). Tracked as a follow-up.

---

## Runbook

**Quarterly (owner):** re-read each instruction file against the code; update examples and
token/API names; bump `lastReviewed`; delete rules for patterns that no longer exist.

**On a pattern change (whoever makes it):** update `AGENTS.md` (source of truth) in the
same PR; check whether a `*.instructions.md` or doc references the old pattern.

**On a repeated AI mistake (reviewer):** add a concise rule to the most specific file
(`ui.instructions.md` for UI, else `AGENTS.md`); link the PR.

**When adding a new topic area:** add `.github/instructions/<topic>.instructions.md` with
`applyTo`, `owner`, `lastReviewed`; reference it from `copilot-instructions.md`.
