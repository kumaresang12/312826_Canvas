# Plugin Model Questions

> These questions affect the `RouteManifest` contract, plugin loading, and Phase 2 scope.
> The Phase 1 compile-time model is built and working — these questions apply to anything beyond that.

---

## Future Guests — Named in Architecture Spec

The Accenture PowerPoint (Diagram B) names four future guest packages beyond UMP-Brief. These are not hypothetical — they are explicitly in the target architecture:

| Package | Name | Status |
|---------|------|--------|
| `@riai/ump-brief` | UMP Brief flow | In migration |
| `@riai/mcp-console` | MCP Console | Future guest #2 |
| `@riai/llm-form-engine` | LLM Form Engine | Future guest #3 |
| `@riai/collaboration` | Collaboration | Future guest #4 |

- [ ] **Are these the confirmed future guests, and in what order do they land?**  
  The spec names them but gives no sequencing. Which team owns each? Do any of them have active development happening now (like UMP-Brief) that would accelerate the need for the shell harness?

- [ ] **Does any of these guests need to be ready before Phase 1 sign-off?**  
  If `@riai/mcp-console` is already being built by another team, the `@riai/shell-harness` dev environment (§8 of the MD analysis) becomes urgent, not deferred.

---

## Shell Harness (`@riai/shell-harness`)

- [ ] **The PowerPoint explicitly states this is needed when guest #2 lands — when does guest #2 land?**  
  The shell harness is a stub provider package that lets guest engineers run their plugin standalone without needing the full Canvas stack (no Keycloak, no BFF, no UMP API).  
  Components it needs: `MockAuthProvider`, `MockThemeProvider`, `HarnessRouter` (MemoryRouter + RouteManifest), MSW mock handlers.  
  **Do not build this until guest #2 has a confirmed team and start date.** Building it for a single guest (UMP-Brief) is overhead the one team can absorb by running the integrated mode.

---

## VSCode Extension Context

- [ ] **Canvas runs in both web and VSCode — does the plugin architecture need to work inside the VSCode extension?**  
  Camilo confirmed (Teams conversation) that the app runs in both web and VSCode. The current shell uses `BrowserRouter` and assumes a DOM + browser environment. If plugins need to run inside a VSCode webview:
  - `BrowserRouter` may need to be replaced with `MemoryRouter` (no browser history API in webviews)
  - Auth is different — no cookies, no BFF session; VSCode extension can hold tokens differently
  - The plugin contract (`RouteManifest`, `themeTokens`, `componentOverrides`) would still work but the shell bootstrap would need a VSCode-aware adapter  
  **Do not build any of this until confirmed.** If VSCode support is required, flag it as a separate workstream before Phase 1 sign-off.

---

## Security — Phase 2 Script Injection

- [ ] **`registerRemote` injects `<script src="...">` from an arbitrary URL — what's the trust boundary?**  
  The current `injectScript` method in `PluginRegistry.ts` appends a `<script>` tag for any URL passed in a `PluginConfig`. In Phase 2 this means whoever controls the plugin manifest controls what JS runs in the shell. Before Phase 2 goes live, one of these mitigations must be in place:
  - **URL allowlist** — shell validates `entryPoint` against a known set of origins before injecting
  - **Content Security Policy header** — server sets a `script-src` CSP that only permits known plugin CDN origins
  - **Subresource Integrity (SRI)** — plugin manifest includes a `integrity` hash; `<script integrity="...">` enforces it  
  
  This is not a Phase 1 concern (plugins are compile-time workspace imports). Flag it before Phase 2 planning starts.

---

## Plugin Discovery & Registration

- [ ] **How are plugins registered in production?**  
  Currently plugins are statically imported in `packages/shell/src/plugins/index.ts`. In production, how does the shell know which plugins to load? Options:
  - Static list in app config (simple, works for Phase 1)
  - Server-driven manifest (K8s ConfigMap or API response)
  - User-role-based loading (only load plugins the authenticated user has access to)  
  We need to know this before designing any "dynamic plugin loading" work.

- [ ] **What is the trigger for Phase 2 (Module Federation / runtime loading)?**  
  Camilo's analysis mentions Module Federation as a future option. What business condition drives the move to Phase 2? Is it: number of teams, independent deploy cadences, bundle size, or something else? Without this, Phase 2 is premature.

---

## Auth & Access Control

- [ ] **Is route-level access control a requirement?**  
  Currently `useAuth()` provides `user` and `isAuthenticated`. There is no role/permission check on routes. Do plugins need to gate routes based on user roles/permissions, or is "authenticated = can see everything" the model for now?

- [ ] **Who provides the auth token in production?**  
  The `BffCookieAdapter` returns `null` for `getToken()` — correct for cookie-based auth where the browser never holds the token. But does any plugin need to make direct API calls that require a token, or do all API calls go through the BFF? This affects whether `getToken()` ever needs a real implementation.

- [ ] **What happens when the BFF session expires mid-session?**  
  The current model redirects to login on 401. Is there a session-refresh / silent-renew requirement, or is a hard redirect to login acceptable?

---

## Plugin Contract

- [ ] **Will any plugin need to communicate with another plugin?**  
  The current contract is shell→plugin only (shell provides auth, theming, routing). If Plugin A needs to call Plugin B, that's a cross-plugin communication model that isn't in the current contract. Is this a requirement?

- [ ] **Are plugin `guestId` values stable / assigned by someone, or developer-chosen?**  
  Currently `hello-world-plugin` uses `'hello-world'` as its `guestId`. In a multi-team environment, who assigns these? Is there a registry?
