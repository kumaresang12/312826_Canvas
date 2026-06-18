---
description: Systematic story acceptance review — checks a dev's branch against AC, flags drift, then digs into comments/parallel PRs/epic only when drift is found. Outputs a standup-ready action list.
argument-hint: <RIAI-ID>
allowed-tools: Bash, Read, Grep, Glob
# WebFetch intentionally excluded — Confluence pages are listed as URLs for manual reading, not auto-fetched
---

# /story-review — Story acceptance review

You are performing a PM-level story review. The argument is `$1` — must match `RIAI-\d+` (e.g. `RIAI-1234`). If it doesn't, stop and ask.

This is NOT a line-level code review. It is a **story-vs-implementation check** run in two passes:
- **Pass 1 (always):** fetch story, find branch, read code, check each AC
- **Pass 2 (only if drift found):** dig into why — stale AC, parallel platform change, or genuine implementation gap

The goal is to be fast on healthy stories and thorough only where it matters.

> **Workspace paths:** examples below use `~/code/riai/` as the workspace root (where the `312826_*` repos sit side by side). If yours differs, substitute it — or resolve it as the parent of the current repo: `WORKSPACE="$(dirname "$(git rev-parse --show-toplevel)")"`.

---

## PASS 1 — Always run

### 1. Fetch the Jira story

```
node ~/code/riai/312826_ump-productmanagement/tools/jira-mcp-server/scripts/call-tool.mjs jira_get_issue '{"issueKeyOrId":"$1"}'
```

Extract:
- Title, type, status, assignee, sprint, epic link (field: `customfield_10014` or `parent.key` — use whichever is non-null)
- Description (user story + background)
- Acceptance criteria (`customfield_10040`)
- Linked issues (blocks / blocked-by / relates-to) with their current status

Do NOT read comments yet — that's Pass 2.

If the response contains an `error` field, surface it verbatim and stop.

### 2. Find the branch and PR

```bash
git -C ~/code/riai/312826_ump ls-remote --heads origin | grep "/$1"
git -C ~/code/riai/312826_Canvas ls-remote --heads origin | grep "/$1"
gh pr list --repo Accenture-NEU/312826_ump --state all --limit 30 | grep -w "$1"
gh pr list --repo Accenture-NEU/312826_Canvas --state all --limit 30 | grep -w "$1"
```

Note: open / draft / closed / missing for each repo.

If **no branch is found** in either repo: note this in the PR field of the output header as "no branch found", skip steps 3–4 (nothing to read), and flag it directly in the **Standup drop** as the primary action item — the dev needs to push a branch before review can proceed.

### 3. Read the implementation

For each branch found, read the key files. Focus on:
- Main implementation file(s)
- Models / contracts (Pydantic, TypeScript types)
- One test file to understand what's covered

Limit: no more than 6 files. Use judgment — router + models + test is usually enough.

### 4. Check each AC

Go through every acceptance criterion. For each, determine:
- ✅ **Met** — code clearly satisfies it (cite file:line)
- ⚠️ **Partial** — something is missing or wrong (be specific)
- ❌ **Missing** — no evidence in the code

Also check:
- **Story intent vs implementation** — does what was built match what the title says? e.g. story says "Create agent" — is there actually a LangGraph `StateGraph`, or just a raw LLM call?
- **PR status** — is a PR open, or is the branch sitting without one?

### 5. Gate check — is there drift?

**Drift** = any ⚠️ or ❌ AC, OR a meaningful gap between story title/intent and implementation.

- **No drift** → go straight to the short output below. Stop. Do not run Pass 2.
- **Drift found** → continue to Pass 2 before forming a conclusion.

---

## PASS 2 — Only run if drift found

The goal of Pass 2 is to answer: **is this drift because the AC is stale, or because the implementation missed something?** These require very different responses.

### 6. Read recent comments on the Jira issue

From the **Step 1 response** (already in context — do **not** re-fetch), read the `comment.comments` array and look at the last 5 entries. Look for:
- Scope changes from Sergio, Ken, or the architect after the AC was written
- Clarifications that explicitly narrow or expand what "done" means
- FE/BE contract agreements between devs

If a comment explains the drift (e.g. "Sergio said: no Enterprise Memory needed"), the AC is **stale** — the story was right when written but the platform moved. Flag this differently from a genuine implementation gap.

### 7. Check parallel PRs for platform changes

Look at open PRs and PRs merged in the last 14 days across both repos — a platform change merged yesterday is exactly the scenario this step is meant to catch:

```bash
gh pr list --repo Accenture-NEU/312826_ump --state open --limit 20
gh pr list --repo Accenture-NEU/312826_ump --state merged --limit 10 --search "merged:>$(date -d '14 days ago' +%Y-%m-%d)"
gh pr list --repo Accenture-NEU/312826_Canvas --state open --limit 20
gh pr list --repo Accenture-NEU/312826_Canvas --state merged --limit 10 --search "merged:>$(date -d '14 days ago' +%Y-%m-%d)"
```

Ask: is there a parallel PR that changed a platform pattern this story depends on?
- A new streaming approach (AG-UI)
- A new auth pattern
- A new model or contract shape
- An ontology or domain rewrite that affects this story's surface

Read the PR titles and bodies — not the diffs. Just enough to know if something landed or is in-flight that makes this story's AC or implementation out of date.

### 8. Check the epic for big-picture impact

**If no epic link was found in Step 1** (both `customfield_10014` and `parent.key` are null), skip the fetch below and note "no parent epic" in the **Intent gap** section of the output. Sub-tasks and standalone stories often have no epic — that's expected.

Otherwise, fetch the parent epic:

```
node ~/code/riai/312826_ump-productmanagement/tools/jira-mcp-server/scripts/call-tool.mjs jira_get_issue '{"issueKeyOrId":"<epic-link-from-step-1>"}'
```

Read its description. Ask:
- Does the drift in this story block or distort the epic's goal?
- Is the gap a demo-cut that the epic explicitly tolerates, or a real gap that breaks the epic's value?
- Are there sibling stories in the epic where the same pattern applies (i.e. is this drift systemic)?

Also read `investigations/agui-feasibility.md` if the story involves streaming or agent-UI — this is the live platform direction document.

### 9. Classify the drift

Having read comments, parallel PRs, and the epic, classify each drift item:

| Classification | Meaning | Right action |
|---|---|---|
| **AC stale** | Story written correctly but platform moved after | Update AC / close as descoped; no dev action |
| **Implementation gap** | Dev missed a real requirement that's still current | Dev fixes before merge |
| **Intentional demo-cut** | Gap is real but explicitly scoped out (documented in comments or story) | Confirm it's documented; ensure a follow-up ticket exists |
| **Platform misalignment** | Parallel PR changed what "correct" looks like | Dev aligns before merge; coordinate with parallel PR author |

---

## Output

Always output all five sections. In the no-drift case, sections 2–4 will be short.

---

**Story review: $1 — [title]**
*Assignee: [name] | Sprint: [sprint] | PR: [UMP #N / Canvas #N / none]*

**AC coverage**
One line per criterion: ✅/⚠️/❌ + criterion text (shortened) + evidence or gap

**Intent gap**
[Did the implementation match the story title and description? If drift was found and Pass 2 was run, classify it: stale AC / implementation gap / intentional demo-cut / platform misalignment. If no drift: "None — implementation matches story intent."]

**Platform alignment** *(skip detail if no drift)*
[Key checks: AG-UI events, LangGraph pattern if agent story, auth, per-client LLM routing, contract accuracy. ✅/⚠️/❌ each. One line per check.]

**Technical flags** *(skip if none)*
[Numbered list of real bugs or contract issues found while reading. Cite file + issue. If none: "None found."]

**Standup drop** *(copy-paste ready)*
[3–6 bullet action items for the dev, phrased as direct asks. If no action needed: "No action — story looks good, open the PR if not already done."]

---

End with:
```
Review complete. Share with [assignee] or drop the standup section in the team chat.
```

---

## What this does NOT do

- Run tests or CI
- Replace a GitHub code review (this is PM-level, not line-level)
- Fetch Confluence pages automatically (list any found URLs for manual reading)
- Transition Jira state (use `/story-done` for that)

---

## Feedback

If a platform check doesn't apply to your story (e.g. a story intentionally skips LangGraph), note it in `agentic-workflow/personas/pm.md` under open questions, or drop a note in standup.
