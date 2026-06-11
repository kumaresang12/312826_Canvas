# Authentication

RIAI Canvas uses a **BFF (Backend for Frontend) cookie session** model in production. The browser never holds downstream tokens — the BFF middleware validates the cookie and injects the `Authorization: Bearer` header server-side before forwarding requests to upstream APIs.

---

## The Model

```
Browser                  BFF                    Keycloak / Upstream API
   │                      │                              │
   ├─ GET /v1/auth/me ────►│                              │
   │  (cookie: session)    ├─ validate session            │
   │◄─ 200 { email, ... } ─┤                              │
   │                       │                              │
   ├─ GET /v1/api/briefs ──►│                              │
   │  (cookie: session)     ├─ exchange session → Bearer ─►│
   │                        │◄─────────── 200 data ────────┤
   │◄───────────── 200 ─────┤                              │
```

**Consequences for plugin developers:**

1. Call APIs using **relative URLs** (e.g. `/v1/api/briefs`). The cookie travels automatically.
2. **Never construct `Authorization: Bearer` headers** in frontend code. The BFF handles this.
3. `useAuth().user` gives you the user's identity for display and route gating — not for auth headers.

---

## `useAuth()` — The plugin API

```tsx
import { useAuth } from '@riai/canvas-contracts';

const MyComponent: React.FC = () => {
  const { user, isAuthenticated, state, logout } = useAuth();

  if (state === 'loading') return <p>Loading...</p>;
  if (!isAuthenticated) return <p>Not authenticated</p>;

  return (
    <div>
      <p>Signed in as {user?.email}</p>
      <p>Groups: {user?.groups.join(', ')}</p>
      <button onClick={logout}>Sign out</button>
    </div>
  );
};
```

### `AuthContextValue`

| Property | Type | Description |
|---|---|---|
| `user` | `AuthUser \| null` | Currently signed-in user, or `null` |
| `isAuthenticated` | `boolean` | `true` after a successful session check |
| `state` | `'loading' \| 'loaded'` | `'loading'` during initial adapter initialisation |
| `logout` | `() => Promise<void>` | Ends the session (redirects to the BFF logout) |
| `login` | `((returnTo?) => void) \| undefined` | Redirect to SSO login (production adapter only) |

### `AuthUser`

| Property | Type | Description |
|---|---|---|
| `email` | `string` | User's email address |
| `name` | `string \| undefined` | Display name (if provided by identity provider) |
| `groups` | `string[]` | Keycloak group memberships — used for route access gating |
| `id` | `string \| undefined` | Stable user id (Keycloak `sub`), when available |
| `roles` | `string[] \| undefined` | Keycloak roles. Adapters map roles → `groups` so gating works even if the BFF only returns roles |
| `tenant` | `string \| undefined` | Tenant id, when provided (used for tenant theming) |

---

## Route Access Control

Restrict a route to specific Keycloak groups using `requiredGroups` in the `RouteDefinition`:

```ts
routes: [
  {
    path: '/briefs/admin',
    component: AdminPage,
    navLabel: 'Admin',
    requiredGroups: ['riai-admins'],     // only members of this group can access
  },
  {
    path: '/briefs',
    component: BriefsPage,
    navLabel: 'Briefs',
    requiredGroups: [],                  // empty = accessible to all authenticated users
  },
],
```

> **Implementation note:** `requiredGroups` is enforced by the shell's `RouteGuard` (in `router/routes.tsx`) — it checks `user.groups` before rendering the plugin's page and shows an "Access denied" message if the user lacks every required group. An empty array means any authenticated user can access the route. How an **unauthenticated** user is treated depends on the host's `auth` config (next section). Plugins just declare `requiredGroups`; they don't implement the check.

---

## Login UX — auto-redirect vs your own landing

By default the shell **bounces unauthenticated users straight to SSO** (the production gate). A host app can opt out and show its **own login landing** (e.g. a "Login with SSO" page) via the `auth` prop on `CanvasProvider`:

```tsx
<CanvasProvider
  auth={{
    autoLogin: false,   // don't auto-bounce; render the app so it can show a login landing
    loginPath: '/',     // where to send an unauthenticated user who hits a GUARDED route
  }}
>
```

`auth` is an `AuthConfig` (defaults to `{ autoLogin: true }`):

| Field | Default | Behaviour |
|---|---|---|
| `autoLogin` | `true` | `true`: unauthenticated users are redirected to SSO immediately. `false`: resolve as unauthenticated and render the app — **public routes (no `requiredGroups`) render**, so your landing/login page shows. The landing calls `useAuth().login()` to start SSO. |
| `loginPath` | – | Only used when `autoLogin: false`. An unauthenticated user who hits a **guarded** route (one with `requiredGroups`) is redirected here (your landing route), with the attempted location preserved as `?returnTo=<path>` so you can return them after login. |

Both the `AuthProvider` (whether to bounce to SSO) and the `RouteGuard` (how to treat each route) read this **one** config, so the gate is coherent — there is no lone flag that half the auth system ignores. The decision is a pure, tested helper, `resolveRouteAccess()` in `router/routes.tsx` (`allow` / `blank` / `redirect-login` / `forbidden`; see `tests/shell/auth-redirect.test.ts`).

---

## Auth Adapters

The shell selects an adapter at startup based on the `VITE_CANVAS_AUTH` config value. Both adapters satisfy the `AuthAdapter` interface from `@riai/canvas-contracts`.

### `BffCookieAdapter` — Production

**When:** `VITE_CANVAS_AUTH=bff-cookie`. The BFF base URL comes from
`VITE_CANVAS_API_URL` (falls back to the legacy `VITE_API_BASE_URL` / `__RIAI_CONFIG__`).

```
initialize() → GET {API}/v1/auth/me (credentials:'include', 2s/8s timeout)
               → parses { authenticated, user:{ id|sub, email, name|preferred_username,
                 roles, groups, tenant } }; maps roles → groups for route gating
               → not authenticated / timeout / network error: handled gracefully

login(returnTo) → redirects the browser to the BFF SSO login
                  ({API}/login?return_to=…&frontend_origin=…)

getToken()   → always returns null (BFF injects Bearer server-side)

logout()     → redirects to {API}/logout?return_to=/ (a navigation, NOT a fetch),
               sets a logout-in-progress flag, clears local state
```

Two more pieces wire up around it:

- **`AuthProvider`** exposes `login()` and, by default, **bounces unauthenticated users
  to SSO** after `initialize()` (guarded against a logout→re-login loop). Set
  `auth={{ autoLogin: false }}` on `CanvasProvider` to render your own login landing
  instead — see [Login UX](#login-ux--auto-redirect-vs-your-own-landing).
- **`authFetch`** (`api/auth-fetch.ts`) sends cookies, strips `Authorization`, and on
  **401/403 redirects to SSO** (except `/v1/auth/me`, or with an `X-Skip-Sso-Redirect`
  header).
- **`useIdleSessionManager`** logs the user out after 30 minutes of inactivity.

### `OfflineDevelopmentAdapter` — Local Dev

**When:** `VITE_CANVAS_AUTH` is not set, or set to `'offline'`

```
initialize() → immediately authenticates as dev@riai.local
               (no network call, no backend required)

getToken()   → returns 'offline-dev-token' (stub value for local testing)

logout()     → clears local state
```

The dev user is:

```ts
{
  email: 'dev@riai.local',
  name: 'Dev User',
  groups: ['riai-developers'],
}
```

This means you can develop and test any plugin that gates on `riai-developers` group membership without a running backend.

---

## Adding a New Auth Adapter

If a new deployment environment requires a different auth mechanism (e.g. VS Code extension token bridge, PKCE flow for a non-BFF deployment), add a new adapter:

1. Create `packages/shell/src/auth/adapters/MyNewAdapter.ts`
2. Implement the `AuthAdapter` interface from `@riai/canvas-contracts`
3. Add a case to `packages/shell/src/auth/Adapters.ts`:

```ts
case 'my-new-adapter':
  const { MyNewAdapter } = await import('./adapters/MyNewAdapter');
  return new MyNewAdapter();
```

4. Set `VITE_CANVAS_AUTH=my-new-adapter` in the deployment config

No other files need to change. The adapter selection is the only seam.

---

## Auth in Tests

In unit tests, mock the auth adapter directly:

```ts
import { vi } from 'vitest';

vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
  ok: true,
  json: async () => ({ email: 'test@riai.com', groups: ['riai-users'] }),
}));
```

In component tests (using React Testing Library), wrap your component in a mock `AuthProvider`:

```tsx
const mockAuthValue: AuthContextValue = {
  user: { email: 'test@riai.com', groups: ['riai-users'] },
  isAuthenticated: true,
  state: 'loaded',
  logout: vi.fn(),
};

render(
  <AuthContext.Provider value={mockAuthValue}>
    <MyComponent />
  </AuthContext.Provider>
);
```

See `tests/shell/auth-adapters.test.ts` for unit test examples for both adapters.
