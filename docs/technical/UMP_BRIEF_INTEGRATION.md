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
