---
description: Load full context for a Jira story before starting dev work (v0 prototype)
argument-hint: <RIAI-ID>
allowed-tools: Bash, Read, Grep, Glob
---

# /story — Story context loader (v0 prototype)

You are helping a developer start work on a Jira story. The argument is `$1` — it must look like `RIAI-1234`. If it doesn't, stop and ask the user for a valid RIAI ticket ID.

> **This is a v0 prototype** — Confluence integration is not yet wired up (script doesn't exist). When you encounter Confluence links in the issue body, list them for the dev to open manually rather than fetching them.

> **Workspace paths:** examples below use `~/code/riai/` as the workspace root (where the `312826_*` repos sit side by side). If yours differs, substitute it — or resolve it as the parent of the current repo: `WORKSPACE="$(dirname "$(git rev-parse --show-toplevel)")"`.

## Steps to perform

### 1. Fetch the Jira issue

Run the existing script (note the argument key is `issueKeyOrId`, not `key`):
```
node ~/code/riai/312826_ump-productmanagement/tools/jira-mcp-server/scripts/call-tool.mjs jira_get_issue '{"issueKeyOrId":"$1"}'
```

The output is large (~60KB+) — extract only what's needed for the summary, don't echo the raw response back to the dev. The Jira MCP server reports failures inside the normal tool result payload text as an object with an `error` field (for example `{ "error": "..." }`), not as `"isError": true`. If the tool response contains an `error` field, surface that error message verbatim and stop.

If that error message indicates an auth failure, tell the dev to check `tools/jira-mcp-server/.env` and stop.

From the response, extract:
- Title, type (Story/Bug/Task), status, priority, sprint
- Assignee
- Description body
- Acceptance criteria (`customfield_10040` — should be ADF with a Gherkin code block)
- Labels, components, fix versions
- Linked issues (blocks, blocked-by, relates-to)
- Confluence URLs in the description body (look for `atlassian.net/wiki/` links)

### 2. Read PM repo context

Look for context relevant to this story:
- Skim `decisions/` for files matching the story's component or theme (use Grep on the story's component/labels)
- Skim `architecture/` for files relevant to the area being changed
- Read `status.md` to see if this story is mentioned in current sprint state
- Skim recent files in `stand-ups/` (last 3) for any standup mentions of this ticket

### 3. Read arch blueprints if relevant

If the story touches FastAPI service code, OPA policies, OTEL, or k8s:
- Peek at relevant files in `~/code/riai/312826_architecture_blueprints/python-fastapi/`
- Identify the canonical pattern that applies

### 4. Cross-repo signal (if applicable)

If the story touches a UMP API surface:
- Grep `~/code/riai/312826_Canvas/` and `~/code/riai/312826_Integration-Hub/` for consumers of the affected endpoint or contract
- Note any consumers found — these are coordination points

If those repos aren't cloned, just note that cross-repo signal was skipped.

### 5. Recent commits

Check `~/code/riai/312826_ump/` for commits touching the same module(s) in the last 14 days:
```
git -C ~/code/riai/312826_ump log --since='14 days ago' --oneline -- <relevant-paths>
```

### 6. Summarize for the dev

Output the following to the dev, in this order:

1. **What this story asks for** — 1 paragraph in plain English
2. **Acceptance criteria** — list each, marked ✅ complete / ⚠️ partial / ❌ missing
3. **Linked decisions** — file path + 1-2 line snippet of what's relevant
4. **Arch alignment** — which blueprint pattern applies, any deviations to be aware of
5. **Confluence links found** — list URLs for manual reading (since we have no script yet)
6. **Cross-repo consumers** — list any found, or "none" / "skipped (repo not cloned)"
7. **Recent activity** — recent commits in the same area
8. **Open questions** — things the dev should clarify before coding (missing AC, ambiguous spec, blocked by another ticket)
9. **Suggested first moves** — three concrete next actions in order

### 7. Hand off — DO NOT start coding

End with this exact line:
```
Ready when you are. Confirm "go" to start, or tell me what to fix in this context first.
```

Wait for the dev's go-ahead. Do not write code, edit files, or create branches yet.

## What this prototype does NOT do (yet)

- Fetch Confluence pages automatically (script not built — Dev One scope)
- Auto-create the git branch
- Write a draft AC if missing
- Score the story on tracer-bullet criteria (future, when AFK lands)
- Anything in `/story-done` (close-out is a separate command, not yet built)

If the dev asks for any of these, acknowledge they're known gaps and either skip or do them manually.

## Feedback channel

This is a v0 prototype. If anything is wrong, missing, or annoying, the dev should:
- Edit `agentic-workflow/personas/dev.md` with what would have been better, OR
- Drop a note in the standup chat

Iteration is expected.
