# Backend & Security Questions

> These questions are outside the Canvas shell's codebase — they concern the BFF and
> upstream APIs that the shell and its plugins talk to. The shell cannot enforce any of
> this unilaterally; it depends entirely on the backend teams implementing it correctly.
>
> The shell's `RouteGuard` is **UX only** — it hides routes from users who lack a group,
> but it is bypassable via browser devtools. The questions below are about the server-side
> layers that provide the actual security guarantee.

---

## ⚠️ Critical — BFF endpoint authorisation

- [ ] **Does the BFF enforce Keycloak group membership on every protected API endpoint — not just at login?**

  This is the single most important security question. The shell's `RouteGuard` checks
  `user.groups` from the React context (populated at login from the BFF session). A
  determined user can modify that React context in devtools and get past the route guard.
  What they **cannot** do is forge the `httpOnly` session cookie — so every API call the
  page makes still carries the real Keycloak session.

  The BFF must therefore re-validate the Keycloak JWT on **every request**, not just when
  the cookie is first issued. Specifically:

  - A route that requires `canvas:admin` in the shell must have a corresponding BFF
    middleware check that reads the Keycloak groups claim from the JWT and returns 403
    if it's absent.
  - "Validated at login" is not sufficient — Keycloak groups can be revoked mid-session.
    The BFF should re-check on every request (JWTs are short-lived; Keycloak introspection
    or short TTL + refresh handles this).

  _If the BFF does NOT do this, a client-side bypass gives a user a working page. The
  shell has no way to compensate for a backend that trusts the client._

---

## BFF architecture basics (we need to understand this)

- [ ] **What is the BFF technology stack?**
  We know it exists and that it handles cookie-based auth (the shell's `BffCookieAdapter`
  calls `/v1/auth/me`, `/v1/auth/logout`). We don't know: Node/Express? .NET? Azure API
  Management? This matters for understanding what auth middleware patterns to recommend.

- [ ] **How does the BFF validate the Keycloak session on incoming requests?**
  Options (each has different security properties):
  - **JWT validation locally** (fast, no Keycloak call per request) — but relies on short
    token TTL + refresh for revocation to work.
  - **Keycloak token introspection per request** (slower, but revocation is instant).
  - **JWKS public key validation** (fast, standard, no Keycloak round-trip but revocation
    lag equals token TTL).
  The answer affects how quickly a revoked user loses access — relevant if an employee
  is terminated and needs to be locked out within seconds rather than minutes.

- [ ] **Does the BFF use PKCE + confidential client, or implicit flow?**
  Implicit flow is deprecated (OAuth 2.1). PKCE with a confidential client (client secret
  held server-side in the BFF) is the current standard and is required for OWASP
  compliance. The shell assumes BFF handles this — but we should confirm.

- [ ] **Are the BFF API endpoints documented anywhere (OpenAPI/Swagger)?**
  The shell needs to know: `/v1/auth/me`, `/v1/auth/logout` — what do they return?
  What other endpoints will UMP-Brief plugins call? Without a contract, any plugin team
  building on top of the BFF is guessing. This is a blocker for UMP-Brief development.

---

## Session & cookie security

- [ ] **Are session cookies set with `httpOnly`, `Secure`, and `SameSite=Strict`?**
  These three flags together prevent the main classes of session hijacking:
  - `httpOnly` — JavaScript cannot read the cookie (blocks XSS token theft).
  - `Secure` — cookie only sent over HTTPS (blocks plain-HTTP interception).
  - `SameSite=Strict` — cookie not sent on cross-origin requests (blocks CSRF).
  The shell's architecture assumes all three. If `SameSite` is `Lax` instead of `Strict`,
  a CSRF attack becomes possible on state-mutating BFF endpoints.

- [ ] **What is the session lifetime and idle timeout?**
  Long-lived sessions increase the window for session fixation attacks. Industry standard
  is 15–30 min idle timeout with a hard cap of 8–12 hours. Does the BFF implement both?

- [ ] **Is there a logout endpoint that invalidates the server-side session?**
  The shell calls `POST /v1/auth/logout`. Does this invalidate the Keycloak session
  server-side, or just delete the cookie client-side? Cookie deletion alone is not
  sufficient — if the session token was intercepted, deleting the cookie doesn't revoke it.
  True logout requires Keycloak back-channel logout or token revocation.

---

## Content Security Policy & XSS

- [ ] **Is a Content Security Policy (CSP) header set on the shell's HTML responses?**
  A CSP is the primary defence against XSS. It restricts which scripts, styles, and
  origins the browser will execute. Without one, an XSS vulnerability in any plugin
  could be used to exfiltrate data or impersonate the user.

  A strict CSP for Phase 1 (no external scripts) would look like:
  ```
  Content-Security-Policy:
    default-src 'self';
    script-src 'self';
    style-src 'self' 'unsafe-inline';
    connect-src 'self' https://your-keycloak.domain;
    frame-ancestors 'none';
  ```

  Phase 2 (Module Federation / remote plugin scripts) complicates this — remote plugin
  URLs would need to be explicitly whitelisted, which is another reason to nail down
  the Phase 2 security model before it lands.

- [ ] **Is the shell served with `X-Frame-Options: DENY` or `frame-ancestors 'none'` in CSP?**
  Prevents clickjacking — someone embedding the shell in an invisible iframe to harvest
  clicks.

---

## Phase 2 plugin script injection security

- [ ] **How are remote plugin URLs validated before the BFF serves them to the shell?**
  In Phase 2, the shell loads plugin JavaScript from URLs read out of `VITE_RIAI_PLUGINS`
  config (or a BFF endpoint). If those URLs can be tampered with (e.g. a compromised
  config store), an attacker could inject arbitrary JavaScript into the shell.

  Mitigations to discuss:
  - **Subresource Integrity (SRI)** — `<script integrity="sha256-...">` — browser verifies
    the script hash before executing. Requires the build pipeline to produce hashes.
  - **URL allowlist** — BFF only serves plugin URLs from approved domains.
  - **Signed plugin manifests** — plugin registry signs the manifest; shell verifies
    signature before loading.

  This is flagged in `questions/plugin-model.md` too — both files should be resolved
  together.

---

## Audit logging

- [ ] **Does the BFF log auth events (login, logout, 403s, token refresh)?**
  OWASP A09 (Security Logging and Monitoring Failures) is one of the top 10 risks.
  Specifically: failed access attempts to group-gated endpoints should be logged with
  enough detail (user ID, endpoint, timestamp) to detect brute-force or privilege
  escalation attempts. Where do those logs go? Splunk? Azure Monitor? Is there alerting?
