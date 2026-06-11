---
description: End-to-end bug-fix workflow for one RIAI bug — load the ticket from Jira (local PAT script), find/create the branch, locate and fix the code in the right repo, verify live in the preview browser, move the ticket to In Resolution with a comment, then hand off to /open-pr and /review-fix. Sequential by design (these bugs share files).
argument-hint: <RIAI-id> [repo]
allowed-tools: Bash, Read, Edit, Grep, Glob, mcp__Claude_Preview__preview_start, mcp__Claude_Preview__preview_eval, mcp__Claude_Preview__preview_snapshot, mcp__Claude_Preview__preview_screenshot, mcp__Claude_Preview__preview_click, mcp__Claude_Preview__preview_inspect, mcp__Claude_Preview__preview_resize, mcp__Claude_Preview__preview_console_logs
---

# /fix-bug — Fix one RIAI bug end to end

You are fixing a single Jira bug, `$1` (must match `RIAI-\d+` — if not, stop and ask). `$2` is an optional repo slug (`ump` / `Canvas`); infer it from the ticket if omitted. This chains into `/open-pr` then `/review-fix` — it does **not** replace them.

**Scope discipline:** these brief-config bugs mostly live in the same Canvas files (`UmpBriefEditPage.tsx`, `SectionCard.tsx`). If the user is working a cluster of related UI bugs, fix them on **one branch / one PR** rather than one branch per ticket — note that up front and confirm the batch before branching.

> **Workspace paths:** examples below use `~/code/riai/` as the workspace root (where the `312826_*` repos sit side by side). If yours differs, substitute it — or resolve it as the parent of the current repo: `WORKSPACE="$(dirname "$(git rev-parse --show-toplevel)")"`.

---

## 1. Load the bug from Jira (local PAT script — NOT MCP)

Jira MCP is blocked by enterprise policy. Use the local PAT script via Bash:

```bash
cd ~/code/riai/312826_ump-productmanagement
node tools/jira-mcp-server/scripts/call-tool.mjs jira_get_issue '{"issueKeyOrId":"'"$1"'"}'
```

The payload is `result.content[0].text` (a JSON string — parse it). Extract: `summary`, `status.name`, `priority.name`, `assignee.displayName`, `reporter.displayName`, `description` (ADF — walk the `content` tree for text), acceptance criteria (`customfield_10040`), and the **last few comments** (`comment.comments[]`) — QA often pastes repro steps / screenshots there.

Surface a one-line summary of the bug + repro to the user before touching code. If the ticket is already `Resolved/Closed/Cancelled`, stop and say so.

---

## 2. Pick the repo and find/create the branch

Decide the repo from the bug (UI/right-rail/card → `312826_Canvas`; API/intent/agent/extraction → `312826_ump`).

```bash
REPO_DIR=~/code/riai/312826_Canvas   # or .../312826_ump
git -C "$REPO_DIR" ls-remote --heads origin | grep "/$1" || echo "no existing branch"
```

- **Branch exists** → check it out, pull, build on it.
- **None** → create from `dev`, name `fix/RIAI-<id>-<short-slug>` (must satisfy `^(fix|feat|hotfix)/RIAI-\d+-[A-Za-z0-9-]+$`):

```bash
git -C "$REPO_DIR" fetch origin dev -q
git -C "$REPO_DIR" checkout -b fix/$1-<slug> origin/dev
```

For a **batch**, name the branch after the lead ticket and reference the others in the PR body.

---

## 3. Locate the code

Grep for the symptom area — component name, label text, the CSS class, the handler. Read the relevant file(s) before editing. For the brief-config bugs the usual suspects are:
- `web/src/pages/UmpBriefEditPage.tsx` — card states, gating, panel layout
- `web/src/components/brief/SectionCard.tsx` — card surface, selection, kebab
- `web/src/components/brief/sectionState.ts` — card-state derivation

Don't guess — confirm the cause in the code first (we've been burned by "already fixed" calls; verify the actual mechanism).

---

## 4. Fix it

Make the minimal change that satisfies the ticket + AC. Match surrounding style and the Figma spec where it's a fidelity bug (side-by-side compare pixels — don't declare "matches Figma" from a hex spot-check). Reference the ticket in a code comment only where it helps a future reader.

---

## 5. Verify live (Canvas UI bugs)

Never ask the user to check manually — verify in the preview browser.

1. `preview_start` if no server is running (Canvas: `pnpm -C web dev`).
2. Drive to the brief-edit surface (navigating to `/brief/pending?prompt=<encoded>` drives the stream without needing native input typing).
3. `preview_snapshot` / `preview_inspect` to confirm the fix; `preview_resize` for responsive/width bugs; `preview_console_logs` for errors.
4. `preview_screenshot` to capture proof for the PR/ticket.

For `ump` API bugs, verify with the affected test: `uv run pytest <file> -k <pattern>` (LiteLLM creds are in `.env`; local dev does **not** need AWS SSO).

If it doesn't reproduce-then-pass, keep digging — don't push a guess.

---

## 6. Move the ticket forward (local PAT script)

RIAI bug workflow has no native "In Progress": **New → Analyse (In Analysis) → Resolve (In Resolution)**; `Cancel → Cancelled`. Transition to **In Resolution** once the fix is in hand, and add a comment with what changed + how it was verified. (Find the transition id with the script's update/transition tool; comment with `jira_add_comment`.)

```bash
node tools/jira-mcp-server/scripts/call-tool.mjs jira_add_comment \
  '{"issueKeyOrId":"'"$1"'","commentBody":"Fixed in <branch>. <root cause + change>. Verified <how>. PR: <url once opened>."}'
```

Don't mark anything Done/Resolved — QA retests; that's their gate, not ours.

---

## 7. Hand off

Commit the fix (specific files only, no `Co-Authored-By` trailer, secret-scan first), then:

```
/open-pr            # push + create PR + request Copilot
/review-fix <pr>    # once Copilot's comments land
```

Then go back to step 6 and drop the PR URL into the Jira comment.

---

## Output

```
RIAI-<id> — <summary>
  Repo/branch:  <repo> / <branch>
  Root cause:   <one line>
  Fix:          <file:line> — <what changed>
  Verified:     <preview screenshot / passing test>
  Jira:         → In Resolution, commented
  Next:         /open-pr  (then /review-fix)
```

---

## What this does NOT do

- Use the Atlassian MCP — always the local PAT script (`call-tool.mjs`).
- Mark the bug Resolved/Done/Closed — QA retests.
- Open the PR or merge — that's `/open-pr` + a human gate.
- Fix unrelated things it notices — flag those separately, keep the branch scoped to the ticket(s).

---

## Feedback

If a bug turns out to be a backend/frontend split (UI hides a real API gap, like RIAI-5272), note it and fix both halves on their own tickets/branches rather than forcing one PR across repos.
