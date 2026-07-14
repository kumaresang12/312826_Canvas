import React from "react";
import { HelloWorld } from "@riai/canvas-ui";
import type { PluginModule } from "@riai/canvas-contracts";

/**
 * Hello World Plugin — skeleton guest for RIAI Canvas.
 *
 * Demonstrates two things:
 *
 * 1. ROUTING: contributes a RouteManifest so the shell automatically
 *    adds this page to the sidebar and router — no shell code changes needed.
 *
 * 2. COMPONENT OVERRIDE: replaces the default HelloWorld component from
 *    @riai/canvas-ui with its own version. This is the mechanism guests with their
 *    own design language (e.g. UMP) will use to apply custom primitives
 *    without touching @riai/canvas-ui or @riai/canvas-shell.
 */

// ── Guest page component ──────────────────────────────────────────────────────

const HelloWorldPage: React.FC = () => (
  <div style={{ padding: 24 }}>
    <h1
      style={{
        fontSize: 24,
        fontWeight: 700,
        marginBottom: 16,
        color: "var(--riai-text-primary)",
      }}
    >
      👋 Hello from hello-world-plugin
    </h1>

    <p
      style={{
        fontSize: 14,
        color: "var(--riai-text-secondary)",
        marginBottom: 24,
        lineHeight: 1.6,
      }}
    >
      This page was registered by the <strong>hello-world-plugin</strong> via
      its <code>RouteManifest</code> — the shell's sidebar and router picked it
      up automatically. No changes to <code>routes.tsx</code> or{" "}
      <code>Sidebar.tsx</code> were needed.
    </p>

    {/*
      This is <HelloWorld> from @riai/canvas-ui, but this plugin has registered
      an override for it. The registry redirects this render to OverriddenHelloWorld —
      and that same override also applies to any shell-native page that uses
      <HelloWorld> (e.g. the User Profile page). Shell pages don't change at all.
    */}
    <HelloWorld message="Rendered via componentOverrides — this plugin replaced the @riai/canvas-ui version globally" />
  </div>
);

// ── Component override ────────────────────────────────────────────────────────

/**
 * Plugin-owned version of the HelloWorld component.
 *
 * Registered in componentOverrides below — anywhere the shell renders
 * <HelloWorld> via the ComponentOverrideRegistry, this version is used instead.
 *
 * For real guests (e.g. UMP), this is how they apply their own design language
 * globally without forking @riai/canvas-ui.
 */
const OverriddenHelloWorld: React.FC<{ message?: string }> = ({
  message = "Hello from the plugin override",
}) => (
  <div
    style={{
      display: "inline-block",
      padding: "16px 20px",
      border: "2px solid var(--riai-primary)",
      borderRadius: "8px",
      background: "var(--riai-primary-faint)",
    }}
  >
    <p
      style={{
        margin: 0,
        color: "var(--riai-primary)",
        fontFamily: "inherit",
        fontSize: "14px",
        fontWeight: 600,
      }}
    >
      🎨 {message}
    </p>
  </div>
);

// ── Plugin module export ──────────────────────────────────────────────────────

const pluginModule: PluginModule = {
  id: "hello-world-plugin",

  routeManifest: {
    guestId: "hello-world",
    basePath: "/hello",
    routes: [
      {
        path: "/",
        component: HelloWorldPage,
        navLabel: "Hello World",
        // navIcon can be a @riai/canvas-ui icon name (real SVG) or any emoji string
        navIcon: "chat",
      },
    ],
  },

  componentOverrides: {
    // Replace @riai/canvas-ui's HelloWorld globally with our styled version
    HelloWorld: OverriddenHelloWorld as React.ComponentType<
      Record<string, unknown>
    >,
  },

  /**
   * Scoped design token overrides — applied only to this plugin's pages.
   *
   * The shell wraps our routes in a <div style={themeTokens}>, so these
   * values override the shell's defaults within our page content. Shell chrome
   * (sidebar, header) is rendered outside that div and stays unchanged.
   *
   * This is how a guest with its own design language (e.g. UMP-Brief with its
   * cream/ink Figma palette) achieves visual isolation without touching @riai/canvas-ui
   * or the shell — just declare your tokens here.
   */
  themeTokens: {
    "--riai-primary": "#7c3aed",
    "--riai-primary-hover": "#6d28d9",
    "--riai-primary-faint": "#f5f3ff",
    "--riai-surface": "#faf9ff",
    "--riai-text-primary": "#1e1033",
  },

  onLoad: () => console.info("[hello-world-plugin] loaded"),
  onUnload: () => console.info("[hello-world-plugin] unloaded"),
};

export default pluginModule;

// Assign to window for Phase 2 IIFE / runtime loading compatibility
if (typeof window !== "undefined") {
  (window as unknown as Record<string, unknown>).PluginModule = pluginModule;
}
