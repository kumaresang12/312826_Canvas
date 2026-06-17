# Canvas — Code Repo Context

This is the **Canvas web** repo — the browser-facing surface of the RIAI platform. UMP capabilities (brief authoring, AG-UI streaming, audience/competitor canon) reach end users through Canvas.

**AIR ID:** 314623 (Reinvention.AI / UMP product line)
**Platform:** Part of RIAI. All RIAI repos under `Accenture-NEU` org, prefix `312826_`.

---

## ⚠️ UMP frontend has carved out of Canvas (RIAI-6534)

The UMP brief/insights frontend **has carved out of this repo** into its own Canvas-shell
**guest plugin**, `@riai/ump-web`, which now lives in the **`312826_ump` monorepo** under
[`web/`](https://github.com/Accenture-NEU/312826_ump/tree/dev/web) (alongside the FastAPI
backend under `backend/`). Carve-out branch: `feat/RIAI-6534-ump-frontend-carve-out`
([312826_ump#53](https://github.com/Accenture-NEU/312826_ump/pull/53)).

**For agentic work, this means:**
- **Do new UMP brief/insights UI work in `312826_ump/web`, not here.** Read its
  [`web/CLAUDE.md`](https://github.com/Accenture-NEU/312826_ump/blob/dev/web/CLAUDE.md)
  for the guest-plugin rules (shell-stubs seam, `/ump` basePath, harness-is-not-the-shell).
- The UMP files in **this** repo (`web/src/pages/Ump*.tsx`, `web/src/components/brief/*`,
  `web/src/features/agui/*`, `web/src/api/ump-api*`) are the **legacy in-Canvas copy**,
  **pending decommission** once the guest runs in the real shell. Don't start new feature
  work against them — changes should land in `312826_ump/web` and be ported, not the reverse.
- Canvas remains the **host shell** UMP renders inside, and still **calls the UMP API**
  over HTTP — that integration is unchanged.

---

## Branching

- **Default branch:** `dev`
- **Shared Canvas integration branch for UMP work:** `feat/RIAI-0000-ump-dev` — the team is converging here as the integration target before each merge to `dev`. PR #494 is the bridge from current UMP work to this branch.
- **Active UI feature branch:** `feat/RIAI-4963-update-brief-flow-ui` (PR #486) — brief flow UI work.
- **Branch naming (enforced):** `^(feat|fix|hotfix)/RIAI-\d+-[A-Za-z0-9-]+$` — must reference a real Jira ticket.
- **No direct push to `dev`** — PR only. Force-push blocked by repo rules; cleanup goes on top as new commits.

---

## Sister repos that matter for UMP work

| Repo | Local path | Role |
|---|---|---|
| [`312826_ump`](https://github.com/Accenture-NEU/312826_ump) | `<workspace>/312826_ump` (run from `dev`) | **Monorepo** — `backend/` = UMP API (FastAPI) Canvas calls; `web/` = `@riai/ump-web`, the carved-out UMP guest frontend (RIAI-6534, see banner above). `dev` serves `/v1/briefs:stream` + section-chat directly. |
| [`312826_ump-productmanagement`](https://github.com/Accenture-NEU/312826_ump-productmanagement) | `<workspace>/312826_ump-productmanagement` | Backlog, decisions, design references, planning |

> Local paths above use `<workspace>` as a placeholder — substitute the parent directory where you've cloned the RIAI repos (e.g. `~/code/riai`, `~/work/riai`, etc.).

See the UMP API repo's `CLAUDE.md` for API design conventions (AIP-136 colon-verbs, X-Tenant-ID, AG-UI gotchas) — Canvas adheres to them at the client seam.

---

## Local dev stack

Bring up bottom-up: Postgres → UMP API → Canvas web.

```bash
# 1. Postgres (from the UMP API repo)
cd <workspace>/312826_ump && docker compose up -d   # ump-postgres on :5432

# 2. UMP API (run from dev; remember to `alembic upgrade head` first if the DB has been idle)
cd <workspace>/312826_ump && uv run uvicorn ump_api.app:app --port 8002 --reload

# 3. Canvas web (from this repo)
pnpm --filter @reinvention-ai/canvas-web dev    # :3000
```

### Required Canvas env — `web/.env.local`

```
VITE_AUTH_BYPASS=true
VITE_UMP_API_URL=http://localhost:8002
VITE_API_PROXY_TARGET=http://localhost:8002
```

`VITE_API_PROXY_TARGET` is honoured because `vite.config.ts` now reads it via `loadEnv()` (commits `327f40c9` / `9b9c62dc`). Before that fix the proxy silently fell back to `:8000` and 404'd against the UMP API.

---

## Auth — dev-stub Bearer pattern

When `VITE_AUTH_BYPASS=true`, `web/src/api/ump-api.ts` (`umpAuthHeaders()`) injects an **unsigned JWT** with the claims the UMP API gate expects:

| Claim | Value |
|---|---|
| `sub` | `amara@being.com` |
| `realm_access.roles` | `["planner"]` |
| `groups` | `["312826-RIAI-ump-N-marketeer"]` (matches `require_marketeer_group`) |

The same header is forwarded to the AG-UI stream subscription via `web/src/features/agui/useBriefStream.ts`. The UMP API requires `UMP_AUTH_STUB=1` to accept the unsigned token; presence of the header is still mandatory.

`X-Tenant-ID` is required on every REST call (Canvas sends `being-global` in dev). Without it the UMP API hard-refuses unless `UMP_ALLOW_DEFAULT_TENANT=1`.

---

## Brief flow file map (RIAI-4963 implementation) — ⚠️ LEGACY (pending decommission)

> **These files are the in-Canvas copy of the UMP brief flow, now superseded by the
> carve-out (RIAI-6534).** The canonical home is `312826_ump/web/src` (`@riai/ump-web`).
> This map is kept for reference until the in-Canvas routes are decommissioned — do **new**
> brief/insights work in `312826_ump/web`, not against the paths below.

| Path | Responsibility |
|---|---|
| `web/src/pages/UmpBriefNewPage.tsx` | Welcome "Hello, Amara" screen + Being shell sidebar |
| `web/src/pages/UmpBriefEditPage.tsx` | Canvas with 9 section cards, chrome, Edit Sections TOC, sticky progress + Complete bar + submit modal + Success screen |
| `web/src/components/brief/SectionCard.tsx` | Primitive used by every block |
| `web/src/components/brief/CanonPanel.tsx` | Right-rail context panel |
| `web/src/components/brief/RichTextEditor.tsx` | Tiptap editor — Competitor Context + Messaging |
| `web/src/components/brief/UploadPicker.tsx` | Document upload UI |
| `web/src/components/brief/UmpSourceModal.tsx` | Source selection modal |
| `web/src/components/brief/AttachmentChip.tsx` | Uploaded-doc chip |
| `web/src/components/brief/CalendarPicker.tsx` | Timeline custom calendar |
| `web/src/features/agui/useBriefStream.ts` | AG-UI client hook + JSON-Patch accumulator |
| `web/src/features/agui/briefStreamAgent.ts` | AG-UI agent wiring |
| `web/src/api/ump-api.ts` | REST client — Bearer + `X-Tenant-ID` + brief-id normalisation + colon-verb actions |

---

## Cross-seam gotchas

### Brief-id format differs between stream and REST

| Surface | Format | Example |
|---|---|---|
| AG-UI stream events | `brief-<32hex>` (no dashes) | `brief-792384684d8e46fcac019737de2a2359` |
| REST endpoints | `brief-<uuid-with-dashes>` | `brief-79238468-4d8e-46fc-ac01-9737de2a2359` |

`normaliseBriefId()` in `web/src/api/ump-api.ts` reformats at the client seam. **Don't ship raw stream ids to REST calls** — they 404.

### AIP-136 colon-verb action endpoints

Use colon, not slash. Common 404 trap.

- `POST /v1/briefs:stream`
- `POST /v1/briefs/{id}:submit`
- `POST /v1/briefs/{id}:clarify`

### AG-UI client subscriber quirk

`@ag-ui/client` invokes `onStateSnapshotEvent` / `onStateDeltaEvent` **before** applying the snapshot/delta to `agent.state`. Read from `event.snapshot` / `event.delta` directly in the callback — the `state` arg is the *previous* state. The manual JSON-Patch accumulator in `useBriefStream.ts` exists for exactly this reason.

---

## Reference materials

| Resource | Where |
|---|---|
| Figma file for RIAI-4963 | `TOPXfvGf5IBw7JRnX5nkx9` → page **Flow** (24 frames) |
| Local Figma screenshots | `<workspace>/312826_ump-productmanagement/design-references/RIAI-4963-brief-flow/` (gitignored, re-pasteable from Figma) |
| Showcase orchestration plan | `<workspace>/312826_ump-productmanagement/planning/ump-showcase-orchestration-plan.md` (branch `feat/RIAI-4963-showcase-plan`) |

---

## Git hygiene — CRITICAL

- **Never** `git add -A` or `git add .`. Stage specific files. `.DS_Store`, `.claude/`, agent scratch, and `.env.local` slip in otherwise.
- **Pre-commit secret scan** is mandatory (May 2026 `KEYCLOAK_CLIENT_SECRET` incident). Before staging:

```bash
git diff --cached | grep -iE \
  'sk-[a-zA-Z0-9_-]{20,}|[a-fA-F0-9]{32,}|client[_-]?secret\s*[=:].{4,}|password\s*[=:].{4,}|api[_-]?key\s*[=:].{4,}|bearer\s+[a-zA-Z0-9._-]{30,}'
```

Expect noisy false positives (prose, commit SHAs, placeholders) — eyeball each hit, don't suppress. If a real value lands: rotate first (Antonio for Keycloak, Sergio for LiteLLM), then forward-scrub. History rewrite is blocked.

- Acceptable in docs / `.env.example`: `<from SSM: /env/path>` or `<ask team for key>`. Never an inline token.

---

## Team

**UMP team:** Ji Yun Lee (lead) · Sheel Sadan (architect) · Ken Concagh (DevOps/PM) · Colemann O'Malley (product) · Carlo Gallo (PM) · Umesh Chathoth (PM/tech) · Malvika Kar (PM support).

**RIAI platform contacts:** Sergio F. González (SRE / CI/CD) · Eloy Domingo (platform lead) · Antonio (Keycloak) · Marta (Jira).

---

## See also

- [`<workspace>/312826_ump/CLAUDE.md`](../312826_ump/CLAUDE.md) — UMP API conventions, AG-UI streaming gotchas, LiteLLM env, naming standards
- [`<workspace>/312826_ump-productmanagement/CLAUDE.md`](../312826_ump-productmanagement/CLAUDE.md) — backlog, decisions, AWS / SSM access
- [`<workspace>/CLAUDE.md`](../CLAUDE.md) — workspace-level RIAI context, live env URLs, MCP setup
