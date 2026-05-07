# UMP Brief Integration — Canvas 0.2

## Overview

This document captures the current state of the UMP Campaign Brief Creation integration in Canvas, local dev setup, and what needs to change before production.

**Feature branch:** `feat/RIAI-4425-canvas-brief-integration`  
**Jira:** RIAI-4425  
**Related UMP branch:** `feat/RIAI-4425-brief-agent-orchestrator` (no open PR — iterating on branch)

---

## ⚡ Quickstart for Colleagues (local, no VPN needed)

### 1 — Clone and install Canvas

```bash
cd 312826_Canvas/web
npm install
```

### 2 — Create `.env.local` (auth bypass — no Keycloak/VPN required)

```bash
# Canvas Web — Local Dev
VITE_AUTH_BYPASS=true          # skips Keycloak, injects a fake Dev User
VITE_UMP_API_URL=http://localhost:8002

VITE_API_BASE_URL=
VITE_KEYCLOAK_URL=https://reinventionai-sandbox.accenture.com/keycloak
VITE_KEYCLOAK_REALM=eng-sandbox1
VITE_KEYCLOAK_CLIENT_ID=ump-web-core
VITE_REDIRECT_URI=http://localhost:3000/auth/callback
VITE_POST_LOGOUT_REDIRECT_URI=http://localhost:3000/auth/logout
VITE_USE_PKCE=true
```

> **Why `VITE_AUTH_BYPASS=true`?** Keycloak requires VPN + a provisioned client (`ump-web-core`) from Antonio. Until that's ready, the bypass injects a fake `Dev User` and writes mock tokens to localStorage. No code changes needed — it's guarded by this env var only.

### 3 — Start UMP API

```bash
cd 312826_ump
# Copy .env.example → .env and fill in LiteLLM key (ask team for LITELLM_API_KEY)
cp .env.example .env

uv run uvicorn ump_api.app:app --host 0.0.0.0 --port 8002 --reload
```

> **No LiteLLM key?** The `intent_extractor` (first agent) will gracefully degrade to an empty objective. The 3 stub agents (audience, competitors, KPIs) return hardcoded Canon fixtures regardless — no LiteLLM needed for those.

### 4 — Start Canvas

```bash
cd 312826_Canvas/web
npm run dev
# → http://localhost:3000
```

### 5 — Test the full flow

1. Go to `http://localhost:3000/home/briefs` — project list ("Good morning, Amara")
2. Click any project row → Project Detail page (AI Tools grid)
3. Click **Brief Creation** card (Foundation section, bold border)
4. Type a campaign prompt → click **Draft Brief** (or press ↵)
5. Watch the 7-second shimmer reveal — real objective from Claude Haiku populates at ~3s
6. Select audience → fill competitive context → messaging → channels → KPIs → Submit
7. Returns to `/home/briefs` — project row shows **In Review** status badge

> **Canvas backend (`:8000`, Postgres) is NOT needed.** All UMP pages use local mock data when backend is unreachable.

---

## Intended User Flow (Acceptance Criteria)

```
/home/briefs  (project list — "Good morning, Amara")
  └─▶ Click project row
        └─▶ /home/ump/projects/:id  (Project Detail — AI Tools grid)
              └─▶ Click "Brief Creation" card (Foundation group)
                    └─▶ /home/projects/:id/brief/new   ← UmpBriefNewPage
                          └─▶ Type prompt → Draft Brief
                                └─▶ /home/projects/:id/brief/:briefId   ← UmpBriefEditPage
                                      └─▶ 7s shimmer → Objective → Audience → Competitors → KPIs
                                            └─▶ Submit → /home/briefs  (status = "In Review")
```

**Reference prototype:** `http://localhost:3100` (repo: `prototype/brief-ui`)

---

## Pages — Current State (0.2b)

| File | Route | Purpose |
|---|---|---|
| `src/pages/BriefsPage.tsx` | `/home/briefs` (**bypassLayout**) | Project list homepage matching prototype — "Good morning, Amara", table with progress bars + status badges, "In Review" driven by localStorage |
| `src/pages/UmpProjectDetailPage.tsx` | `/home/ump/projects/:projectId` (**bypassLayout**) | Project detail page matching prototype — avatar header, 4 metadata cards, AI Tools \| Tasks tabs, Foundation/Ideation/Production grid |
| `src/pages/UmpBriefNewPage.tsx` | `/home/projects/:projectId/brief/new` (**bypassLayout**) | "What are we briefing?" prompt entry — breadcrumb header, left-aligned title, textarea + suggestion chips |
| `src/pages/UmpBriefEditPage.tsx` | `/home/projects/:projectId/brief/:briefId` (**bypassLayout**) | Split-panel brief editor — 7s shimmer reveal, real LLM chat output, audience/KPI selection, submit |

### Supporting files

| File | Purpose |
|---|---|
| `src/types/brief.ts` | Brief domain types |
| `src/api/ump-api.ts` | UMP API client (createBrief, getBrief, patchBrief, submitBrief) |
| `src/components/brief/ChatPanel.tsx` | Left-side chat panel |
| `src/components/brief/SectionLabel.tsx` | Section label with dot indicator |
| `src/components/brief/types.ts` | ChatMessage type |

---

## In Review Status — How It Works

The "In Review" badge is driven purely by `localStorage` — no Canvas backend call required.

1. `UmpBriefEditPage.handleSubmit()` writes:
   ```js
   localStorage.setItem(`ump:brief:${projectId}`, 'InReview')
   ```
2. `BriefsPage` reads all `ump:brief:*` keys on mount → flips matching row status to "In Review" (amber badge)
3. `UmpProjectDetailPage` reads the same key → shows "Brief In Review" amber badge in AI Tools header + "In Review" subtitle on Brief Creation card

To reset, clear the key from browser DevTools: `localStorage.removeItem('ump:brief:spring-2025')`.

---

## Dev Auth Bypass — What It Does and How to Revert

### What it does

`VITE_AUTH_BYPASS=true` activates a dev bypass in `AuthProvider.tsx`:
- Skips Keycloak PKCE init entirely
- Injects a fake `Dev User` into React auth state
- Writes fake tokens to `localStorage` so session-api calls don't throw "User not authenticated"

### When to revert

Once VPN access is confirmed (contact Frank/Raul) and Keycloak `ump-web-core` client is provisioned (contact Antonio):

1. Remove `VITE_AUTH_BYPASS=true` from `.env.local`
2. The `DEV_AUTH_BYPASS` block in `AuthProvider.tsx` will automatically be skipped — **no code changes needed**

---

## UMP API Client

`src/api/ump-api.ts` reads `VITE_UMP_API_URL` from `RuntimeConfig` (fallback: `http://localhost:8002`).

| Function | UMP Endpoint | Purpose |
|---|---|---|
| `createBrief(prompt, projectId)` | `POST /projects/{id}/briefs` | Create brief + start LangGraph pipeline |
| `getBrief(briefId)` | `GET /projects/{id}/briefs/{briefId}` | Fetch orchestration results |
| `patchBrief(briefId, patch)` | `PATCH /projects/{id}/briefs/{briefId}` | Update brief fields |
| `submitBrief(briefId)` | `POST /projects/{id}/briefs/{briefId}/submit` | Finalize + mark submitted |

---

## What Is Completed (0.2b ✅)

1. ✅ **BriefsPage** — project list table matching prototype (Good morning greeting, delivery dates, assignee avatars, progress bars, status badges)
2. ✅ **UmpProjectDetailPage** — project detail matching prototype (4 metadata cards, AI Tools/Tasks tabs, Foundation/Ideation/Production grid)
3. ✅ **UmpBriefNewPage** — matches prototype screenshot (breadcrumb header, left-aligned "What are we briefing?", Press ↵ footer, suggestion chips)
4. ✅ **Brief editor chat** — user's original prompt shown as bubble at top; then "This looks like a Campaign Brief, right?"; real LLM output during shimmer phase
5. ✅ **Shimmer animation** — always plays on landing (7s staggered reveal), `agentDone` bypass removed
6. ✅ **Post-submit redirect** — `→ /home/briefs` (project list with "In Review" status visible immediately)
7. ✅ **In Review status** — localStorage-driven, shows on BriefsPage rows and UmpProjectDetailPage AI Tools header
8. ✅ **No backend dependency** — all UMP pages use `bypassLayout: true` + local mock data; no Canvas `:8000` or VPN needed

---

## Open / Next Steps (0.3)

1. **Real audience/competitor/KPI agents** — `audience_matcher`, `competitor_searcher`, `kpi_recommender` still return `canon.py` fixtures. Skill prompts updated (`agents/skills/*.md`) — ready to wire when LiteLLM access confirmed.

2. **Token forwarding** — `ump-api.ts` attaches Keycloak token when present; once Keycloak is live, verify UMP API validates end-to-end. (Blocked on VPN + Antonio's client setup)

3. **UI review / polish pass** — UI comments deferred. PR will be created after UI is finalised. Branch: `feat/RIAI-4425-canvas-brief-integration`.

4. **Sidebar "Briefs" nav** — Still present as a dev shortcut. Remove or replace once final nav structure is confirmed.

5. **Mock data replacement** — `BriefsPage` and `UmpProjectDetailPage` use hardcoded dev mock rows. Wire to real Canvas project API once backend is accessible locally.


## Overview

This document captures the current state of the UMP Campaign Brief Creation integration in Canvas, local dev setup, and what needs to change before production.

**Feature branch:** `feat/RIAI-4425-canvas-brief-integration`  
**Jira:** RIAI-4425  
**Related UMP branch:** `feat/RIAI-4425-brief-agent-orchestrator` (PR #6, not yet merged)

---

## ⚡ Quickstart for Colleagues (local, no VPN needed)

### 1 — Clone and install Canvas

```bash
cd 312826_Canvas/web
npm install
```

### 2 — Create `.env.local` (auth bypass — no Keycloak/VPN required)

```bash
# Canvas Web — Local Dev
VITE_AUTH_BYPASS=true          # skips Keycloak, injects a fake Dev User
VITE_UMP_API_URL=http://localhost:8002

VITE_API_BASE_URL=
VITE_KEYCLOAK_URL=https://reinventionai-sandbox.accenture.com/keycloak
VITE_KEYCLOAK_REALM=eng-sandbox1
VITE_KEYCLOAK_CLIENT_ID=ump-web-core
VITE_REDIRECT_URI=http://localhost:3000/auth/callback
VITE_POST_LOGOUT_REDIRECT_URI=http://localhost:3000/auth/logout
VITE_USE_PKCE=true
```

> **Why `VITE_AUTH_BYPASS=true`?** Keycloak requires VPN + a provisioned client (`ump-web-core`) from Antonio. Until that's ready, the bypass injects a fake `Dev User` and writes mock tokens to localStorage. No code changes needed — it's guarded by this env var only.

### 3 — Start UMP API

```bash
cd 312826_ump
# Copy .env.example → .env and fill in LiteLLM key (ask team for LITELLM_API_KEY)
cp .env.example .env

uv run uvicorn ump_api.app:app --host 0.0.0.0 --port 8002 --reload
```

> **No LiteLLM key?** The `intent_extractor` (first agent) will gracefully degrade to an empty objective. The 3 stub agents (audience, competitors, KPIs) return hardcoded Canon fixtures regardless — no LiteLLM needed for those.

### 4 — Start Canvas

```bash
cd 312826_Canvas/web
npm run dev
# → http://localhost:3000
```

### 5 — Test the flow

1. Go to `http://localhost:3000` — you're logged in as "Dev User"
2. Click any project → **AI Tools** section → **Brief Creation** card
3. Type a campaign prompt → Submit
4. Watch the 7-second shimmer reveal (real objective from Claude Haiku populates at ~3s)
5. Select an audience → fill competitive context → messaging → channels → KPIs → Submit
6. Returns to Canvas homepage

> **Canvas backend (`:8000`, Postgres) is NOT needed.** `BriefsPage` falls back to 3 hardcoded dev projects when backend is unreachable.

---


## Intended User Flow (Acceptance Criteria)

```
Canvas Homepage (project list)
  └─▶ Click project row
        └─▶ Project Detail page — AI Tools grid
              └─▶ Click "Brief Creation" card (Foundation group)
                    └─▶ /home/projects/:projectId/brief/new   ← UmpBriefNewPage
                          └─▶ Type prompt → Submit
                                └─▶ /home/projects/:projectId/brief/:briefId   ← UmpBriefEditPage
                                      └─▶ AI auto-populates: Objective → Audience → Competitors → KPIs
                                            └─▶ Submit brief → back to Canvas Homepage (status = "In Review")
```

**Reference prototype:** `http://localhost:3100` (repo: `prototype/brief-ui`)  
**Prototype storyboard:** 5 slides covering intent capture → edit canvas → KPI selection → submit

---

## What Has Been Built (0.2a)

### New Pages

| File | Route | Purpose |
|---|---|---|
| `src/pages/UmpBriefNewPage.tsx` | `/home/projects/:projectId/brief/new` | Prompt entry — user types campaign intent |
| `src/pages/UmpBriefEditPage.tsx` | `/home/projects/:projectId/brief/:briefId` | Split-panel brief editor with AI chat |
| `src/pages/BriefsPage.tsx` | `/home/briefs` | **Interim dev page** — project list shortcut (see below) |

### New Files

| File | Purpose |
|---|---|
| `src/types/brief.ts` | Brief domain types |
| `src/api/ump-api.ts` | UMP API client (createBrief, getBrief, patchBrief, submitBrief, listProjectBriefs) |
| `src/components/brief/ChatPanel.tsx` | Chat panel component for edit page |
| `src/components/brief/SectionLabel.tsx` | Section label component |
| `src/components/brief/types.ts` | ChatMessage type |

### Modified Files

| File | Change |
|---|---|
| `src/router/routes.tsx` | Added brief routes + `ROUTE_PATHS.UMP_BRIEF_NEW/EDIT` |
| `src/pages/ProjectDetailPage.tsx` | Added "AI Tools / Create Brief" tile |
| `src/components/Sidebar.tsx` | Added "Briefs" nav entry (interim dev shortcut) |
| `src/config/runtime.ts` | Added `VITE_UMP_API_URL` |
| `src/auth/context/AuthProvider.tsx` | Dev auth bypass (see Local Dev section) |
| `tailwind.config.js` | Added `ink`/`cream` color tokens (used by UmpBriefEditPage) |

---

## Local Development Setup

### Prerequisites

- Node 18+, `pnpm` (or `npm`)
- UMP API running on `:8002` (see UMP repo)
- No VPN needed for local dev (using auth bypass)

### Step 1 — Clone and install

```bash
cd 312826_Canvas/web
npm install
```

### Step 2 — Create `.env.local`

```bash
# Canvas Web — Local Development
VITE_AUTH_BYPASS=true          # skip Keycloak, inject dev user
VITE_UMP_API_URL=http://localhost:8002

VITE_API_BASE_URL=             # empty = Vite proxy (avoids CORS)
VITE_KEYCLOAK_URL=https://reinventionai-sandbox.accenture.com/keycloak
VITE_KEYCLOAK_REALM=eng-sandbox1
VITE_KEYCLOAK_CLIENT_ID=ump-web-core
VITE_REDIRECT_URI=http://localhost:3000/auth/callback
VITE_POST_LOGOUT_REDIRECT_URI=http://localhost:3000/auth/logout
VITE_USE_PKCE=true
```

### Step 3 — Start UMP API

```bash
cd ../../312826_ump
uv run uvicorn ump_api.app:app --host 0.0.0.0 --port 8002 --reload
```

### Step 4 — Start Canvas web

```bash
cd ../312826_Canvas/web
npm run dev
# → http://localhost:3000
```

### Step 5 — Test the flow

1. Go to `http://localhost:3000` → Canvas sidebar → "Briefs" (interim) or navigate to a project  
2. Click "Create Brief"  
3. Type a prompt (e.g. "Launch a summer sunscreen campaign targeting Gen Z in the UK")  
4. Submit → brief editor opens → real Claude Haiku 4.5 extracts the objective  

> **Note:** Canvas backend (`:8000`, Postgres) is NOT needed for brief creation. BriefsPage falls back to 3 dev mock projects when backend is unreachable.

---

## Dev Auth Bypass — What It Does and How to Revert

### What it does

`VITE_AUTH_BYPASS=true` activates a dev bypass in `AuthProvider.tsx`:
- Skips Keycloak PKCE init entirely
- Injects a fake `Dev User` into React auth state
- Writes fake tokens to `localStorage` so session-api calls don't throw "User not authenticated"

### When to revert

Once VPN access is confirmed (contact Frank/Raul) and Keycloak `ump-web-core` client is provisioned (contact Antonio):

1. Remove `VITE_AUTH_BYPASS=true` from `.env.local`
2. The `DEV_AUTH_BYPASS` block in `AuthProvider.tsx` will automatically be skipped (it's already guarded by `import.meta.env.DEV && VITE_AUTH_BYPASS === 'true'`) — **no code changes needed**

### BriefsPage dev mock fallback

`BriefsPage.tsx` shows 3 hardcoded dev mock projects (`spring-2025`, `emea-q3`, `test-proj`) when Canvas backend `:8000` is unreachable. Once Canvas backend is running locally or port-forwarded:
- Delete the `DEV_MOCK_PROJECTS` constant and the `catch` fallback in `BriefsPage.tsx`
- OR remove `BriefsPage` entirely if the entry point moves fully to `ProjectDetailPage` AI Tools grid (see Next Steps)

---

## UMP API Client

`src/api/ump-api.ts` reads `VITE_UMP_API_URL` from `RuntimeConfig` (fallback: `http://localhost:8002`).

It attaches the Keycloak bearer token when present. In dev bypass mode, no token is attached (UMP API currently does not enforce auth in dev).

| Function | UMP Endpoint | Purpose |
|---|---|---|
| `createBrief(projectId, prompt)` | `POST /projects/{id}/briefs` | Create brief + start LangGraph pipeline |
| `getBrief(projectId, briefId)` | `GET /projects/{id}/briefs/{briefId}` | Poll for orchestration results |
| `patchBrief(projectId, briefId, patch)` | `PATCH /projects/{id}/briefs/{briefId}` | Update brief fields |
| `submitBrief(projectId, briefId)` | `POST /projects/{id}/briefs/{briefId}/submit` | Finalize brief |
| `listProjectBriefs(projectId)` | `GET /projects/{id}/briefs` | List all briefs for a project |

---

## Known Gaps / Next Steps (0.2b — completed)

1. ✅ **Entry point alignment** — `ProjectDetailPage` now shows the full AI Tools grid: Foundation (Desk Research, Marketing Insights, **Brief Creation**), Ideation (Image Creation, Copy Creation), Production (Asset Export, Campaign Launch). Brief Creation card has bold border, is clickable; others are dimmed/coming-soon.

2. ✅ **Post-submit redirect** — After `submitBrief()`, `UmpBriefEditPage` redirects to `/home` (Canvas project list). Status display in homepage TBD (requires Canvas↔UMP status sync — deferred).

3. ✅ **Chat shows real LLM output** — During the generating shimmer phase, chat messages now use real data from `brief` (objective from Claude Haiku LLM call, actual budget, real audience count) instead of hardcoded dummy text. The fake "2 Agents" widget only shows on slow-network edge cases before the brief loads.

4. ✅ **Shimmer animation** — Generation animation always plays on landing (7-second staggered reveal: title → objective → budget → audience shimmer → audience cards). Matches prototype behaviour exactly. The `agentDone` bypass that was skipping the animation has been removed.

## Open / Next Steps (0.3)

1. **BriefsPage sidebar entry** — Still present as a dev shortcut (`/home/briefs`). Kept for now; remove when full project-detail entry point is the only UX path.

2. **Real audience/competitor/KPI agents** — `audience_matcher`, `competitor_searcher`, `kpi_recommender` still return `canon.py` fixtures. Skill prompts updated (`agents/skills/*.md`) — ready to wire when LiteLLM access confirmed. (RIAI-4425 follow-on)

3. **Token forwarding** — `ump-api.ts` reads Keycloak token from localStorage; once Keycloak is live, verify UMP API validates it end-to-end. (Blocked on VPN + Antonio's Keycloak client setup)

4. **Homepage project status** — After submit, Canvas homepage does not yet reflect "In Review" status from UMP. Needs either polling or a status sync endpoint.

5. **Sidebar "Briefs" nav** — Uses direct `import fileIcon from "../icons/file.svg"` (not `img()` helper). Keep this pattern for any `src/icons/` assets.
