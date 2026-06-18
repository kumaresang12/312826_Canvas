---
description: Open a PR the RIAI way in one step — validate the branch name against the enforced regex, secret-scan, push, create the PR against dev, and auto-request Copilot review at creation (so nobody has to add it later). Pairs with /review-fix, which closes the loop.
argument-hint: [repo] [--draft]
allowed-tools: Bash, Read, Grep
---

# /open-pr — Open a PR the RIAI way (with Copilot requested)

You are opening a pull request for the **current branch**, end to end, following every RIAI convention so the PR lands clean and Copilot is reviewing it from the moment it opens. `$1` is an optional repo slug (`ump` / `Canvas` / etc.); default to the repo of the cwd. `--draft` opens it as a draft.

The whole point: stop the "open PR → someone remembers to add Copilot → someone says fix the comments" dance. This requests Copilot at creation; `/review-fix <pr>` then closes the loop.

Resolve repo + branch up front:

```bash
ROOT="$(git rev-parse --show-toplevel)"
# Args are order-independent: a repo slug and/or --draft. Parse them apart so
# `/open-pr --draft` doesn't get mistaken for a repo named "--draft".
DRAFT=""; REPO_ARG=""
for a in "$@"; do
  case "$a" in
    --draft) DRAFT="--draft" ;;
    *)       REPO_ARG="$a" ;;
  esac
done
REPO_SLUG="${REPO_ARG:-$(basename "$ROOT" | sed 's/^312826_//')}"
REPO="Accenture-NEU/312826_${REPO_SLUG}"
BRANCH="$(git -C "$ROOT" branch --show-current)"
echo "Repo: $REPO  Branch: $BRANCH  Draft: ${DRAFT:-no}"
```

---

## 1. Guardrails — stop if any fail

**Not on a protected branch:**
```bash
if [ "$BRANCH" = "dev" ] || [ "$BRANCH" = "main" ]; then echo "ON PROTECTED BRANCH — branch first"; exit 1; fi
```

**Branch name matches the enforced regex** `^(feat|fix|hotfix)/RIAI-\d+-[A-Za-z0-9-]+$` (repo rules reject anything else, and the Jira ID must be real):
```bash
echo "$BRANCH" | grep -qE '^(feat|fix|hotfix)/RIAI-[0-9]+-[A-Za-z0-9-]+$' \
  && echo "branch name OK" || { echo "BRANCH NAME INVALID — must be feat|fix|hotfix/RIAI-<id>-<slug>"; exit 1; }
```

Extract the ticket for the PR title/body:
```bash
TICKET="$(echo "$BRANCH" | grep -oE 'RIAI-[0-9]+')"
```

**There are commits to push** (branch is ahead of dev). If `git log origin/dev..HEAD` is empty, stop — nothing to PR.

**No existing open PR for this branch** — if `gh pr view "$BRANCH" --repo "$REPO"` already returns an open PR, surface it and stop (use `/review-fix` instead).

---

## 2. Pre-push secret scan (mandatory)

Same gate as committing — catch anything in the whole branch diff vs dev:

```bash
if git -C "$ROOT" diff origin/dev...HEAD | grep -iE 'sk-[a-zA-Z0-9_-]{20,}|client[_-]?secret[[:space:]]*[=:].{4,}|password[[:space:]]*[=:].{4,}|api[_-]?key[[:space:]]*[=:].{4,}|bearer[[:space:]]+[a-zA-Z0-9._-]{30,}'; then
  echo "REVIEW MANUALLY — possible secret"; exit 1
else
  echo "clean"
fi
```

Lockfile sha256 hashes are false positives. If a real value matches, **abort** — scrub and rotate before pushing.

---

## 3. Push

```bash
git -C "$ROOT" push -u origin "$BRANCH"
```

(Force-push is blocked by repo rules; never use `--force`.)

---

## 4. Create the PR

Write a real body — summary, root cause (for fixes), changes, verification — and link the Jira ticket. Do **not** add a `Co-Authored-By: Claude` or `🤖 Generated with Claude Code` trailer (workspace rule).

`$DRAFT` (resolved up front) adds `--draft` when requested. Capture the new PR's number into `PR` from the URL `gh` prints — step 5 needs it:

```bash
PR_URL="$(gh pr create --repo "$REPO" --base dev --head "$BRANCH" $DRAFT \
  --title "<type>(${TICKET}): <concise summary>" \
  --body "$(cat <<'EOF'
## Summary
…

## Changes
- …

## Verification
- …

Jira: https://acn-reinvention-ai.atlassian.net/browse/<TICKET>
EOF
)")"
PR="$(printf '%s\n' "$PR_URL" | grep -oE '[0-9]+$')"
echo "Opened PR #$PR — $PR_URL"
```

---

## 5. Request Copilot review — the key step

Copilot is a Bot, so `gh pr create --reviewer` won't take it; request it by bot login via the API. This is what makes review automatic instead of someone-remembers:

```bash
gh api --method POST "repos/${REPO}/pulls/${PR}/requested_reviewers" \
  -f 'reviewers[]=copilot-pull-request-reviewer[bot]'
```

If the repo/org already auto-requests Copilot on `dev` (the native ruleset), this is a harmless no-op — leave it in; belt and suspenders.

Optionally also request a human reviewer if the user named one:
```bash
gh pr edit "$PR" --repo "$REPO" --add-reviewer <github-login>
```

---

## Output

```
PR #<n> opened — <repo>
  Branch:  <branch>  (RIAI-XXXX)
  Base:    dev
  Copilot: requested ✅
  URL:     <html_url>

Next: Copilot review lands in ~1–2 min → run /review-fix <n> to close the loop.
```

---

## What this does NOT do

- Commit anything — commit your work first; this only pushes + opens the PR.
- `git add` / `--force` / write a Co-Authored-By trailer.
- Merge or approve — that's a human gate.
- Invent the Jira ticket — the ID comes from the branch name (which the regex guarantees is real).

---

## Feedback

If your repo's `dev` ruleset already auto-requests Copilot org-wide, step 5 becomes redundant — note it in `agentic-workflow/personas/dev.md` so we can simplify the command for that repo.
