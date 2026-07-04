import React from "react";
import { useAuth, useFeatureFlag } from "@riai/canvas-contracts";
import { useToast } from "@riai/canvas-ui";
import type { PluginModule } from "@riai/canvas-contracts";

/**
 * Kitchen Sink Plugin — one live example of every PluginModule contract feature
 * plus the shell services a guest can consume.
 *
 * Feature matrix:
 *
 *   Feature                    | hello-world-plugin  | kitchen-sink-plugin
 *   ─────────────────────────────────────────────────────────────────────────
 *   routeManifest (single)     | ✓                   | —
 *   routeManifest (multiple)   | —                   | ✓ (3 routes)
 *   navLabel / navIcon         | ✓                   | ✓
 *   themeTokens                | ✓ (purple)          | — (zero-cost path)
 *   componentOverrides         | ✓                   | — (no overrides needed)
 *   onLoad / onUnload          | ✓ (console)         | ✓ (with state effect)
 *   bypassLayout: true         | —                   | ✓ (standalone page)
 *   requiredGroups             | —                   | ✓ (admin-only route)
 *   useAuth() in page          | —                   | ✓ (auth info page)
 *   useToast() shell service   | —                   | ✓ (notifications)
 *   useFeatureFlag() service   | —                   | ✓ (flag-gated section)
 *   GuestErrorBoundary         | —                   | ✓ (crash-me button)
 */

// ─────────────────────────────────────────────────────────────────────────────
// Page 1 — /showcase
// Uses useAuth() to display the current user's identity and group membership.
// This is the primary demo for "how does a guest access auth state?"
// ─────────────────────────────────────────────────────────────────────────────

const ShowcasePage: React.FC = () => {
  const { user, isAuthenticated, state } = useAuth();
  const toast = useToast();
  const fancyMode = useFeatureFlag("fancy-mode");
  const [crash, setCrash] = React.useState(false);

  // Throw during render to demo the shell's GuestErrorBoundary (see the section
  // below). Only THIS plugin's page area shows the error — the sidebar, header,
  // and other plugins keep working.
  if (crash) throw new Error("Kitchen-sink: intentional demo error 💥");

  if (state === "loading") {
    return (
      <div
        style={{
          padding: 24,
          color: "var(--riai-text-secondary)",
          fontSize: 14,
        }}
      >
        Loading auth state…
      </div>
    );
  }

  return (
    <div style={{ padding: 24, maxWidth: 640 }}>
      <h1
        style={{
          fontSize: 22,
          fontWeight: 700,
          marginBottom: 8,
          color: "var(--riai-text-primary)",
        }}
      >
        🔬 Contract Showcase
      </h1>
      <p
        style={{
          fontSize: 14,
          color: "var(--riai-text-secondary)",
          marginBottom: 24,
          lineHeight: 1.6,
        }}
      >
        This plugin demonstrates the remaining contract features not shown in{" "}
        <code>hello-world-plugin</code>: <strong>multiple routes</strong>,{" "}
        <strong>useAuth() in a guest page</strong>,{" "}
        <strong>requiredGroups</strong>, and <strong>bypassLayout</strong>.
      </p>

      {/* useAuth() demo ─────────────────────────────────────────── */}
      <Section title="useAuth() — reading auth state inside a guest plugin">
        <Field label="isAuthenticated" value={String(isAuthenticated)} />
        <Field label="user.email" value={user?.email ?? "(not logged in)"} />
        <Field label="user.name" value={user?.name ?? "(not set)"} />
        <Field
          label="user.groups"
          value={user?.groups?.length ? user.groups.join(", ") : "(none)"}
        />
        <Note>
          Imported via{" "}
          <code>{'import { useAuth } from "@riai/canvas-contracts"'}</code>.
          Guests import from shell-contracts only — never from the shell package
          directly (which would create a circular dependency in Phase 2 Module
          Federation).
        </Note>
      </Section>

      {/* requiredGroups demo ───────────────────────────────────── */}
      <Section title="requiredGroups — auth-gated route">
        <p
          style={{
            fontSize: 14,
            color: "var(--riai-text-secondary)",
            marginBottom: 12,
            lineHeight: 1.6,
          }}
        >
          The <strong>Admin Area</strong> route (<code>/showcase/admin</code>)
          is declared with <code>requiredGroups: ['canvas:admin']</code>.
          Navigate to it directly — if your account does not have the{" "}
          <code>canvas:admin</code> Keycloak group, the shell's{" "}
          <code>RouteGuard</code> renders "Access denied" instead of the page.
        </p>
        <p
          style={{
            fontSize: 14,
            color: "var(--riai-text-secondary)",
            lineHeight: 1.6,
          }}
        >
          Your current groups:{" "}
          <code>{user?.groups?.join(", ") || "(none)"}</code>
        </p>
      </Section>

      {/* bypassLayout demo ─────────────────────────────────────── */}
      <Section title="bypassLayout — full-screen guest page">
        <p
          style={{
            fontSize: 14,
            color: "var(--riai-text-secondary)",
            lineHeight: 1.6,
          }}
        >
          The <strong>Standalone Page</strong> route (
          <code>/showcase/standalone</code>) is declared with{" "}
          <code>bypassLayout: true</code>. When you navigate to it, the sidebar
          and header disappear entirely — only the plugin's component renders.
          Useful for full-screen wizards, splash screens, or embedded iframe
          targets.
        </p>
      </Section>

      {/* themeTokens / no-override note ────────────────────────── */}
      <Section title="No themeTokens — the zero-cost path">
        <p
          style={{
            fontSize: 14,
            color: "var(--riai-text-secondary)",
            lineHeight: 1.6,
          }}
        >
          This plugin declares no <code>themeTokens</code>. The shell's{" "}
          <code>PluginScopeWrapper</code> detects the empty map and renders a
          direct pass-through — no wrapper element added to the DOM, no style
          attribute set. The Canvas token values apply here unchanged.
        </p>
      </Section>

      {/* useToast demo ─────────────────────────────────────────── */}
      <Section title="useToast() — shell notification service">
        <p
          style={{
            fontSize: 14,
            color: "var(--riai-text-secondary)",
            marginBottom: 12,
            lineHeight: 1.6,
          }}
        >
          The shell owns one toast stack; guests fire into it via{" "}
          <code>{'import { useToast } from "@riai/canvas-ui"'}</code>. No
          per-plugin toast library — one consistent stack across the whole app.
        </p>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <DemoButton onClick={() => toast.success("Saved successfully")}>
            success
          </DemoButton>
          <DemoButton onClick={() => toast.error("Something failed")}>
            error
          </DemoButton>
          <DemoButton onClick={() => toast.info("Heads up — info")}>
            info
          </DemoButton>
          <DemoButton onClick={() => toast.warning("Careful — warning")}>
            warning
          </DemoButton>
        </div>
      </Section>

      {/* useFeatureFlag demo ───────────────────────────────────── */}
      <Section title="useFeatureFlag() — flag-gated UI">
        <p
          style={{
            fontSize: 14,
            color: "var(--riai-text-secondary)",
            marginBottom: 12,
            lineHeight: 1.6,
          }}
        >
          Gate features per user/tenant/env without code changes. This reads the{" "}
          <code>fancy-mode</code> flag via{" "}
          <code>
            {'import { useFeatureFlag } from "@riai/canvas-contracts"'}
          </code>
          .
        </p>
        <Field label="fancy-mode" value={String(fancyMode)} />
        {fancyMode ? (
          <div
            style={{
              marginTop: 10,
              padding: "10px 14px",
              borderRadius: 8,
              background: "var(--riai-primary-faint)",
              color: "var(--riai-text-primary)",
              fontSize: 14,
            }}
          >
            ✨ Fancy mode is ON — this panel only renders when the flag is
            enabled.
          </div>
        ) : (
          <Note>
            Flag is off. Enable it with{" "}
            <code>VITE_CANVAS_FLAGS={"'{\"fancy-mode\":true}'"}</code> (or the{" "}
            <code>flags</code> prop on <code>CanvasProvider</code>) and this
            section reveals an extra panel.
          </Note>
        )}
      </Section>

      {/* GuestErrorBoundary demo ───────────────────────────────── */}
      <Section title="GuestErrorBoundary — plugin crash isolation">
        <p
          style={{
            fontSize: 14,
            color: "var(--riai-text-secondary)",
            marginBottom: 12,
            lineHeight: 1.6,
          }}
        >
          The shell wraps every plugin's routes in a{" "}
          <code>GuestErrorBoundary</code>. Click below to throw a render error
          from this page — only this plugin's page area shows the error; the
          sidebar, header, and other plugins keep working. "Try again" recovers.
        </p>
        <button
          onClick={() => setCrash(true)}
          style={{
            padding: "8px 14px",
            borderRadius: 6,
            border: "1px solid var(--riai-error, #d32f2f)",
            background: "transparent",
            color: "var(--riai-error, #d32f2f)",
            fontSize: 13,
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          💥 Crash this plugin
        </button>
        <Note>
          A render error <em>outside</em> a plugin (e.g. in the layout) is
          caught by the app-level error boundary instead — the full-screen
          "Something went wrong" page.
        </Note>
      </Section>
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// Page 2 — /showcase/admin
// requiredGroups: ['canvas:admin']
// If the user doesn't have the group, RouteGuard renders "Access denied" before
// this component is ever mounted — this page only renders for admins.
// ─────────────────────────────────────────────────────────────────────────────

const AdminPage: React.FC = () => {
  const { user } = useAuth();

  return (
    <div style={{ padding: 24, maxWidth: 640 }}>
      <h1
        style={{
          fontSize: 22,
          fontWeight: 700,
          marginBottom: 8,
          color: "var(--riai-text-primary)",
        }}
      >
        🔒 Admin Area
      </h1>
      <p
        style={{
          fontSize: 14,
          color: "var(--riai-text-secondary)",
          marginBottom: 24,
          lineHeight: 1.6,
        }}
      >
        You can see this page because your account has the{" "}
        <code>canvas:admin</code> Keycloak group. The <code>RouteGuard</code> in{" "}
        <code>routes.tsx</code> checked{" "}
        <code>user.groups.includes('canvas:admin')</code> before rendering this
        component.
      </p>
      <Section title="How requiredGroups works">
        <p
          style={{
            fontSize: 14,
            color: "var(--riai-text-secondary)",
            marginBottom: 8,
            lineHeight: 1.6,
          }}
        >
          Declared in the <code>RouteManifest</code>:
        </p>
        <pre
          style={{
            background: "var(--riai-surface)",
            border: "1px solid var(--riai-border)",
            borderRadius: 6,
            padding: "12px 16px",
            fontSize: 12,
            lineHeight: 1.7,
            color: "var(--riai-text-primary)",
            overflowX: "auto",
          }}
        >
          {`{
  path: '/showcase/admin',
  component: AdminPage,
  requiredGroups: ['canvas:admin'],
  navLabel: 'Admin Area',
  navIcon: '🔒',
}`}
        </pre>
        <Note>
          Guests never touch <code>routes.tsx</code>. The shell enforces the
          groups check — plugin code doesn't need to implement it.
        </Note>
      </Section>
      <Field label="Logged in as" value={user?.email ?? "(unknown)"} />
      <Field label="Your groups" value={user?.groups?.join(", ") || "(none)"} />
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// Page 3 — /showcase/standalone
// bypassLayout: true
// The shell Layout (sidebar + header) is NOT rendered. Only this component fills
// the viewport. Demonstrates the full-screen / standalone page contract.
// ─────────────────────────────────────────────────────────────────────────────

const StandalonePage: React.FC = () => (
  <div
    style={{
      minHeight: "100vh",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      background: "#0f172a",
      color: "#f8fafc",
      fontFamily: "inherit",
    }}
  >
    <div style={{ textAlign: "center", maxWidth: 480, padding: "0 24px" }}>
      <div style={{ fontSize: 56, marginBottom: 24 }}>⛶</div>
      <h1 style={{ fontSize: 28, fontWeight: 700, marginBottom: 16 }}>
        Standalone Page
      </h1>
      <p
        style={{
          fontSize: 16,
          lineHeight: 1.7,
          color: "#94a3b8",
          marginBottom: 32,
        }}
      >
        The sidebar and header are gone. This route was declared with{" "}
        <code
          style={{
            background: "#1e293b",
            padding: "2px 6px",
            borderRadius: 4,
            fontSize: 13,
          }}
        >
          bypassLayout: true
        </code>
        . The shell rendered only this component — no chrome, no layout wrapper.
      </p>
      <p style={{ fontSize: 14, color: "#64748b", lineHeight: 1.6 }}>
        Use case: full-screen wizards, splash screens, embedded iframe targets,
        or any guest page that needs to own the entire viewport.
      </p>
      <button
        onClick={() => window.history.back()}
        style={{
          marginTop: 32,
          padding: "10px 24px",
          background: "#6366f1",
          color: "#fff",
          border: "none",
          borderRadius: 8,
          cursor: "pointer",
          fontSize: 14,
          fontWeight: 500,
        }}
      >
        ← Back
      </button>
    </div>
  </div>
);

// ─────────────────────────────────────────────────────────────────────────────
// Shared UI helpers (local to this plugin — not from @riai/canvas-ui)
// ─────────────────────────────────────────────────────────────────────────────

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({
  title,
  children,
}) => (
  <div
    style={{
      marginBottom: 28,
      padding: "16px 20px",
      border: "1px solid var(--riai-border)",
      borderRadius: 8,
      background: "var(--riai-surface)",
    }}
  >
    <h2
      style={{
        fontSize: 13,
        fontWeight: 600,
        color: "var(--riai-text-secondary)",
        textTransform: "uppercase",
        letterSpacing: "0.05em",
        marginBottom: 12,
      }}
    >
      {title}
    </h2>
    {children}
  </div>
);

const Field: React.FC<{ label: string; value: string }> = ({
  label,
  value,
}) => (
  <div
    style={{
      display: "flex",
      gap: 12,
      marginBottom: 6,
      alignItems: "baseline",
    }}
  >
    <span
      style={{
        fontSize: 13,
        color: "var(--riai-text-secondary)",
        minWidth: 140,
      }}
    >
      {label}
    </span>
    <code
      style={{
        fontSize: 13,
        color: "var(--riai-text-primary)",
        background: "var(--riai-surface-raised)",
        padding: "1px 6px",
        borderRadius: 4,
      }}
    >
      {value}
    </code>
  </div>
);

const Note: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p
    style={{
      fontSize: 12,
      color: "var(--riai-text-secondary)",
      marginTop: 10,
      lineHeight: 1.6,
      borderLeft: "3px solid var(--riai-border)",
      paddingLeft: 10,
    }}
  >
    {children}
  </p>
);

const DemoButton: React.FC<{
  onClick: () => void;
  children: React.ReactNode;
}> = ({ onClick, children }) => (
  <button
    onClick={onClick}
    style={{
      padding: "8px 14px",
      borderRadius: 6,
      border: "1px solid var(--riai-divider)",
      background: "var(--riai-surface)",
      color: "var(--riai-text-primary)",
      fontSize: 13,
      fontWeight: 500,
      cursor: "pointer",
    }}
  >
    {children}
  </button>
);

// ─────────────────────────────────────────────────────────────────────────────
// Page 4 — /support  (NO navLabel → hidden from the sidebar, but routable)
// A plugin can contribute a route that doesn't show in nav simply by omitting
// `navLabel`. The header "Support" button links here via branding.support.href
// (default '/support'), so the chrome button "just works".
// ─────────────────────────────────────────────────────────────────────────────

const SupportPage: React.FC = () => (
  <div style={{ maxWidth: 720 }}>
    <h1
      style={{
        fontSize: 22,
        fontWeight: 600,
        color: "var(--color-text-primary)",
        marginBottom: 8,
      }}
    >
      Support
    </h1>
    <p
      style={{
        fontSize: 14,
        color: "var(--color-text-secondary)",
        lineHeight: 1.6,
        marginBottom: 16,
      }}
    >
      Served by the <strong>kitchen-sink plugin</strong> at{" "}
      <code>/support</code>. This route has
      <strong>
        {" "}
        no <code>navLabel</code>
      </strong>
      , so it never appears in the sidebar — but it is fully routable. The
      header <strong>Support</strong> button links here (via
      <code> branding.support.href</code>, which defaults to{" "}
      <code>/support</code>).
    </p>
    <p style={{ fontSize: 13, color: "var(--color-text-secondary)" }}>
      Need help? Reach the team at{" "}
      <a
        href="mailto:support@riai.example"
        style={{ color: "var(--color-accent-teal)" }}
      >
        support@riai.example
      </a>
      .
    </p>
  </div>
);

// ─────────────────────────────────────────────────────────────────────────────
// Plugin module export
// ─────────────────────────────────────────────────────────────────────────────

const pluginModule: PluginModule = {
  id: "kitchen-sink-plugin",

  routeManifest: {
    guestId: "kitchen-sink",
    basePath: "/showcase",
    routes: [
      {
        // Route 1: normal layout route, uses useAuth().
        // Default layout ('standard') renders inside the white rounded "card"
        // panel that floats on the app background — the RIAI dashboard look.
        // Set layout: 'centered' or 'full-bleed' to opt into the other variants.
        path: "/",
        component: ShowcasePage,
        navLabel: "Contract Showcase",
        navIcon: "layers",
      },
      {
        // Route 2: requiredGroups — shell enforces access before component mounts
        path: "/admin",
        component: AdminPage,
        requiredGroups: ["canvas:admin"],
        navLabel: "Admin Area",
        navIcon: "shield",
      },
      {
        // Route 3: bypassLayout — no sidebar/header, plugin owns the full viewport
        path: "/standalone",
        component: StandalonePage,
        bypassLayout: true,
        navLabel: "Standalone Page",
        navIcon: "grid",
      },
      {
        // Route 4: NO navLabel → routable but hidden from the sidebar nav.
        // The header Support button (branding.support.href, default '/support')
        // lands here. Omit navLabel for any route you don't want in the nav.
        path: "/support",
        component: SupportPage,
      },
    ],
  },

  // No themeTokens — demonstrates the zero-cost path through PluginScopeWrapper.
  // Canvas token values apply unchanged to all three pages above.

  // No componentOverrides — this plugin uses shell tokens directly, no custom primitives.

  onLoad: () =>
    console.info(
      "[kitchen-sink-plugin] loaded — 4 routes registered (1 hidden from nav)",
    ),
  onUnload: () => console.info("[kitchen-sink-plugin] unloaded"),
};

export default pluginModule;

// Assign to window for Phase 2 IIFE / runtime loading compatibility
if (typeof window !== "undefined") {
  (window as unknown as Record<string, unknown>).PluginModule = pluginModule;
}
