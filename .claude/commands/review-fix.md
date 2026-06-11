---
description: Close out a PR review loop — fetch Copilot + human review comments, classify each, fix the valid ones in code, run tests, commit (no co-author), push, reply, and resolve the addressed threads. Collapses the open-PR → "fix the review comments" → back-and-forth into one pass.
argument-hint: <pr-number> [repo]
allowed-tools: Bash, Read, Edit, Grep, Glob
---

# /review-fix — Close out a PR review loop

You are clearing the review comments on a pull request and pushing the fixes back, end to end. The argument is `$1` — the **PR number**. `$2` is an optional repo slug (`ump` or `Canvas`); if omitted, infer it from the current working directory (the repo whose `.git` you're inside).

This is the loop a human does by hand every time: somebody adds Copilot as reviewer, Copilot leaves comments, somebody says "fix these", and it bounces back and forth. This command does the whole pass once — but **with judgment**, not blind-apply.

Resolve the repo and remote up front:

```bash
# $2 may be "ump" or "Canvas"; default to the repo of the cwd
REPO_SLUG="${2:-$(basename "$(git rev-parse --show-toplevel)" | sed 's/^312826_//')}"
REPO="Accenture-NEU/312826_${REPO_SLUG}"
echo "Working PR #$1 on $REPO"
```

If `$1` is not a number, stop and ask.

---

## 1. Fetch the review state

Get the PR metadata, the review summary, the inline review comments, and the unresolved review threads (the thread IDs are needed to resolve them at the end).

```bash
gh pr view "$1" --repo "$REPO" --json title,state,headRefName,baseRefName,reviewDecision,url
```

Inline comments (Copilot + humans), with file + line + body:

```bash
gh api "repos/$REPO/pulls/$1/comments" \
  --jq '.[] | {id, user: .user.login, path, line: (.line // .original_line), outdated: (.line == null), body}'
```

`line` is `null` on **outdated** comments (the code moved since the comment) — fall back to `original_line` so `path:line` still resolves, and flag `outdated` so you read the *current* source at that location before classifying.

Unresolved review threads (need the GraphQL thread node IDs to resolve later):

```bash
gh api graphql -f query='
{ repository(owner:"Accenture-NEU", name:"312826_'"${REPO_SLUG}"'") {
    pullRequest(number: '"$1"') {
      reviewThreads(first:50) { nodes {
        id isResolved isOutdated
        comments(first:1){ nodes { author{login} path body } }
      } } } } }' \
  --jq '.data.repository.pullRequest.reviewThreads.nodes[]
        | select(.isResolved==false)
        | {thread:.id, outdated:.isOutdated, author:.comments.nodes[0].author.login, path:.comments.nodes[0].path, body:.comments.nodes[0].body}'
```

If there are **no unresolved threads**, say so and stop — nothing to do.

If the PR is already `MERGED` or `CLOSED`, surface that and stop.

---

## 2. Classify every comment — do NOT skip this

For each unresolved comment, decide which bucket it lands in. This is the whole point of the command: a reviewer (especially Copilot) is usually right but **not always**, and a wrong auto-fix is worse than no fix.

| Bucket | Meaning | Action |
|---|---|---|
| **Valid** | The comment is correct and the fix is clear and low-risk | Fix it in code (step 3) |
| **Valid-but-needs-judgment** | Correct concern, but the fix touches behaviour/contract or has >1 reasonable resolution | Do NOT auto-fix. Note it for the user; leave the thread open |
| **Wrong / not applicable** | Reviewer misread the code, or it's a false positive | Do NOT change code. Reply with the reasoning; leave the thread open |
| **Out of scope** | Real issue but unrelated to this PR | Reply suggesting a follow-up ticket; leave open |

Read the actual source around each comment's `path:line` before classifying — never classify from the comment text alone.

Print the classification table to the user before touching any code.

---

## 3. Fix the Valid bucket

For each **Valid** item:
- Read the file, make the minimal change that addresses the comment.
- Match surrounding code style. Add a short comment citing the review only where it aids future readers (e.g. `# Copilot review on PR #<n>: …`) — don't over-annotate.
- Keep each fix scoped to what the comment asked. Do not opportunistically refactor.

---

## 4. Verify

Run the relevant tests for what you changed — not the whole suite unless the change is broad.

- **ump (Python):** `uv run pytest <path-to-affected-test-file> -q` (or `-k <pattern>`)
- **Canvas (TS):** `pnpm -C web test <pattern>` (the `test` script is already `vitest run`, so the pattern is forwarded — don't re-add `--run`) and/or `pnpm -C web run typecheck` for type-only changes (the script is `tsc --noEmit`; there is no bare `tsc` binary on `pnpm -C web tsc`)

If a comment asked for new test coverage, add the test and confirm it passes. Do not push if tests you touched are red — report and stop.

---

## 5. Commit + push

**Pre-commit secret scan** (mandatory, per workspace rule). Scan `git diff HEAD` so it covers **both staged and unstaged** changes about to be committed — plain `git diff` misses anything already staged:

```bash
if git -C "$(git rev-parse --show-toplevel)" diff HEAD | grep -iE 'sk-[a-zA-Z0-9_-]{20,}|client[_-]?secret[[:space:]]*[=:].{4,}|password[[:space:]]*[=:].{4,}|api[_-]?key[[:space:]]*[=:].{4,}|bearer[[:space:]]+[a-zA-Z0-9._-]{30,}'; then
  echo "REVIEW MANUALLY — possible secret"; exit 1
else
  echo "clean"
fi
```

Note: pip/uv lockfile sha256 hashes (`[a-f0-9]{32}`) are false positives — ignore lockfile-only matches, and never stage an incidental `uv.lock` / lockfile churn that isn't part of the fix.

Stage **specific files only** — never `git add -A` / `git add .`:

```bash
git add <file1> <file2>
```

Commit. **No `Co-Authored-By: Claude` trailer** (workspace rule). Reference the PR:

```bash
git commit -m "fix(RIAI-XXXX): address review on PR #$1

- <one bullet per fix, tied to the reviewer's point>"
git push
```

The branch already exists (the PR is open), so a plain `git push` updates it.

---

## 6. Reply + resolve

For each comment, post the matching response, then resolve **only the threads you actually addressed**.

One PR-level reply summarising the fixes (links the commit):

```bash
gh pr comment "$1" --repo "$REPO" --body "Addressed review in <sha>:

1. **<fix>** — <what changed>
…

For the items I did not change: <wrong/needs-judgment items, each with one-line reasoning>."
```

Resolve each **Valid** thread you fixed (use the thread IDs from step 1):

```bash
for TID in <thread-id-1> <thread-id-2>; do
  gh api graphql -f query="mutation { resolveReviewThread(input:{threadId:\"$TID\"}) { thread { id isResolved } } }" \
    --jq '.data.resolveReviewThread.thread | "\(.id) resolved=\(.isResolved)"'
done
```

**Do NOT resolve** the Wrong / needs-judgment / out-of-scope threads — those stay open for the human to decide. Leaving them open and replying with reasoning is the correct outcome, not a failure.

---

## Output

End with a compact summary:

```
PR #<n> (<repo>) — review pass complete
  Fixed & resolved:   <count>  (RIAI-XXXX)
  Replied, left open: <count>  (needs your call / disagreed / follow-up)
  Pushed:             <sha>
  Review decision:    <REVIEW_REQUIRED — still needs human approval to merge>
```

Always remind the user that **resolving Copilot threads does not approve the PR** — a human reviewer (or the required approval) is still needed to merge.

---

## What this does NOT do

- Approve or merge the PR — that's a human gate, always.
- Auto-fix the "needs-judgment", "wrong", or "out-of-scope" buckets — those get a reply, not a code change.
- Add Copilot as a reviewer — that should be automatic at PR creation (enable native auto-request on the target branch in repo/org settings; if it isn't, that's a settings fix, not this command's job).
- `git add -A` / stage lockfile churn / write a Co-Authored-By trailer.
- Transition Jira — use `/story-done` for that.

---

## Feedback

If a reviewer keeps raising the same false positive across PRs, that's a signal to add a Copilot custom-instructions file (`.github/copilot-instructions.md`) to the repo so the noise stops at the source. Note recurring cases in `agentic-workflow/personas/dev.md` under open questions.
