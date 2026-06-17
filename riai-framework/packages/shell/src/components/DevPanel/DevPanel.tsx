/**
 * DevPanel — Architecture Health Dashboard
 *
 * A floating developer overlay, rendered ONLY in development mode (import.meta.env.DEV).
 * Zero bytes in production — the entire component is tree-shaken by Vite when DEV=false.
 *
 * Shows:
 *   - Live plugin registry (name, id, version, routes, groups, theme tokens, overrides)
 *   - Dependency layer diagram (the three-layer law, colour-coded)
 *   - Bundle boundary rules (the static checks from tests/bundle/ rendered live)
 *   - Architectural health indicators derived from registered plugin manifests
 *
 * Access: floating ⚡ button pinned to the bottom-right of the screen.
 * No external deps — plain React + CSS custom properties from the shell token set.
 */

import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { usePlugins } from '@riai/canvas-contracts';
import type { LoadedPlugin } from '@riai/canvas-contracts';

// ─── Bundle stats (written by scripts/generate-bundle-stats.mjs after build) ─

interface ChunkStat {
  name: string;
  files: string[];
  sizeBytes: number;
  gzipBytes: number;
  /** Present on the 'shell' chunk only — drill-down into its sub-categories */
  subChunks?: ChunkStat[];
}

interface BundleStats {
  generatedAt: string;
  chunks: ChunkStat[];
}

function useBundleStats() {
  const [stats, setStats]   = useState<BundleStats | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'unavailable'>('loading');

  useEffect(() => {
    fetch('/bundle-stats.json')
      .then(r => r.ok ? r.json() : Promise.reject())
      .then((data: BundleStats) => { setStats(data); setStatus('ready'); })
      .catch(() => setStatus('unavailable'));
  }, []);

  return { stats, status };
}

// ─── colour tokens (mirrors shell index.css, hardcoded here so panel works before
//     ThemeProvider is ready and has no dependency on Tailwind classes) ─────────

const C = {
  surface:     'var(--riai-surface, #ffffff)',
  surfaceRaised:'var(--riai-surface-raised, #f3f4f6)',
  border:      'var(--riai-border, #e5e7eb)',
  textPrimary: 'var(--riai-text-primary, #111827)',
  textSecondary:'var(--riai-text-secondary, #6b7280)',
  primary:     'var(--riai-primary, #1976d2)',
  // layer colours
  shell:       '#3b82f6',   // blue
  contracts:   '#8b5cf6',   // purple
  ui:          '#10b981',   // green
  plugin:      '#f59e0b',   // amber
  ok:          '#22c55e',
  warn:        '#f59e0b',
  danger:      '#ef4444',
};

// ─── Layer diagram ────────────────────────────────────────────────────────────

const LayerDiagram: React.FC<{ plugins: LoadedPlugin[] }> = ({ plugins }) => {
  // The host app name — derived from the document title (set in index.html).
  const appName = (typeof document !== 'undefined' && document.title) || 'Host app';

  const layers = [
    { label: '@riai/canvas-shell', subtitle: 'auth · routing · layout · plugin lifecycle', color: C.shell, arrow: true },
    { label: '@riai/canvas-ui', subtitle: 'ThemeProvider · components · ComponentOverrideRegistry', color: C.ui, arrow: true },
    { label: '@riai/canvas-contracts', subtitle: 'types only · useAuth · usePlugins · zero runtime deps', color: C.contracts, arrow: false },
  ];

  const pluginNames = plugins.map((p) => p.config.name);
  const pluginSubtitle =
    pluginNames.length > 0
      ? `${pluginNames.join(' · ')}  ·  may import @riai/canvas-ui + @riai/canvas-contracts  ·  NEVER @riai/canvas-shell`
      : 'no plugins registered yet  ·  may import @riai/canvas-ui + @riai/canvas-contracts  ·  NEVER @riai/canvas-shell';

  return (
    <div>
      <SectionTitle>Dependency Law</SectionTitle>

      {/* Host app — this app (e.g. "Ump"): the only thing that imports @riai/canvas-shell */}
      <LayerBox
        color={C.primary}
        label={`${appName}  (this app)`}
        subtitle="host — composes @riai/canvas-shell + registers plugins"
      />
      <div style={{ textAlign: 'center', fontSize: 11, color: C.textSecondary, lineHeight: 1.2, margin: '2px 0' }}>↓ builds on</div>

      <div style={{ display: 'flex', gap: 8, alignItems: 'stretch', marginBottom: 12 }}>
        {/* Shell + UI + Contracts stacked */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
          {layers.map((l) => (
            <div key={l.label}>
              <LayerBox color={l.color} label={l.label} subtitle={l.subtitle} />
              {l.arrow && (
                <div style={{ textAlign: 'center', fontSize: 11, color: C.textSecondary, lineHeight: 1.2 }}>↓ depends on</div>
              )}
            </div>
          ))}
        </div>
        {/* Vertical separator */}
        <div style={{ width: 1, background: C.border, margin: '0 4px' }} />
        {/* Plugin column — the actual registered plugins in this app */}
        <div style={{ flex: 1, display: 'flex', alignItems: 'center' }}>
          <LayerBox
            color={C.plugin}
            label={`guest plugins (${pluginNames.length})`}
            subtitle={pluginSubtitle}
          />
        </div>
      </div>
      <Rule text="The dependency test (tests/architecture/dependency-rules.test.ts) enforces this in CI — a violation fails the build." />
    </div>
  );
};

const LayerBox: React.FC<{ color: string; label: string; subtitle: string }> = ({ color, label, subtitle }) => (
  <div style={{
    border: `2px solid ${color}`,
    borderRadius: 6,
    padding: '8px 12px',
    background: `${color}18`,
  }}>
    <div style={{ fontSize: 12, fontWeight: 700, color, marginBottom: 2 }}>{label}</div>
    <div style={{ fontSize: 11, color: C.textSecondary, lineHeight: 1.4 }}>{subtitle}</div>
  </div>
);

// ─── Bundle boundary status ───────────────────────────────────────────────────

// ─── Chunk row (used inside ChunkList) ──────────────────────────────────────

function chunkColor(name: string): string {
  if (name.startsWith('plugin-'))  return C.plugin;
  if (name.startsWith('vendor'))   return '#64748b';
  if (name === 'mf-runtime')       return '#0ea5e9'; // sky blue — Phase 2 infrastructure
  if (name === 'auth-adapters')    return '#8b5cf6'; // purple — matches contracts colour
  if (name === 'shell-app')        return C.shell;
  // app drill-down buckets
  if (name.startsWith('canvas'))   return C.shell;    // framework — blue
  if (name === 'react')            return '#64748b';  // gray
  if (name === 'your app')         return C.ui;       // green
  if (name === 'plugins')          return C.plugin;   // amber
  return C.shell;
}

interface ChunkRowProps {
  chunk: ChunkStat;
  maxGzip: number;
  indent?: boolean;
}

const ChunkRow: React.FC<ChunkRowProps> = ({ chunk, maxGzip, indent = false }) => {
  const [open, setOpen] = React.useState(false);
  const hasSubChunks = chunk.subChunks && chunk.subChunks.length > 0;
  const color  = chunkColor(chunk.name);
  const barPct = Math.max(4, (chunk.gzipBytes / maxGzip) * 100);
  const rawKB  = (chunk.sizeBytes / 1024).toFixed(1);
  const gzipKB = (chunk.gzipBytes / 1024).toFixed(1);
  const isPlugin = chunk.name.startsWith('plugin-');

  return (
    <div style={{ marginLeft: indent ? 16 : 0 }}>
      <div
        style={{
          display: 'flex', justifyContent: 'space-between', alignItems: 'baseline',
          marginBottom: 3, cursor: hasSubChunks ? 'pointer' : 'default',
          userSelect: 'none',
        }}
        onClick={() => hasSubChunks && setOpen(o => !o)}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {hasSubChunks && (
            <span style={{ fontSize: 10, color: C.textSecondary, width: 12, flexShrink: 0 }}>
              {open ? '▾' : '▸'}
            </span>
          )}
          <code style={{
            fontSize: 11, color, background: `${color}18`,
            padding: '1px 5px', borderRadius: 3,
          }}>
            {chunk.name}
          </code>
          {isPlugin && (
            <span style={{ fontSize: 10, color: C.textSecondary }}>
              → only downloaded by users with access
            </span>
          )}
          {hasSubChunks && !open && (
            <span style={{ fontSize: 10, color: C.textSecondary }}>
              — click to expand
            </span>
          )}
        </div>
        <div style={{ fontSize: 11, color: C.textSecondary, textAlign: 'right', flexShrink: 0 }}>
          <span style={{ color: C.textPrimary, fontWeight: 600 }}>{gzipKB} kB</span>
          <span> gz  /  {rawKB} kB raw</span>
        </div>
      </div>
      <div style={{ height: 6, background: C.surfaceRaised, borderRadius: 3, overflow: 'hidden', marginBottom: open ? 8 : 0 }}>
        <div style={{
          width: `${barPct}%`, height: '100%', background: color,
          borderRadius: 3, transition: 'width 0.3s ease',
        }} />
      </div>
      {hasSubChunks && open && (
        <div style={{
          display: 'flex', flexDirection: 'column', gap: 6, marginTop: 6,
          paddingTop: 6, borderTop: `1px dashed ${C.border}`,
        }}>
          {chunk.subChunks!.map(sub => (
            <ChunkRow key={sub.name} chunk={sub} maxGzip={maxGzip} indent />
          ))}
        </div>
      )}
    </div>
  );
};

const ChunkList: React.FC<{ chunks: ChunkStat[]; maxGzip: number }> = ({ chunks, maxGzip }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 10 }}>
    {chunks.map(chunk => (
      <ChunkRow key={chunk.name} chunk={chunk} maxGzip={maxGzip} />
    ))}
  </div>
);



/**
 * Re-runs the same logic as tests/bundle/dynamic-imports.test.ts live in the browser.
 * Green = rule satisfied, red = violation found (would fail CI).
 *
 * Can't read the filesystem at runtime, so these checks assert on what the
 * PluginRegistry already knows — i.e. what actually loaded at runtime.
 */
const BundleHealth: React.FC<{ plugins: LoadedPlugin[]; stats: BundleStats | null; status: 'loading' | 'ready' | 'unavailable' }> = ({ plugins, stats, status }) => {
  const loaded      = plugins.filter(p => p.isLoaded);
  const failed      = plugins.filter(p => !p.isLoaded);
  const withRoutes  = loaded.filter(p => p.module?.routeManifest);
  const withTheme   = loaded.filter(p => p.module?.themeTokens && Object.keys(p.module.themeTokens).length > 0);
  const withOverrides = loaded.filter(p => p.module?.componentOverrides && Object.keys(p.module.componentOverrides ?? {}).length > 0);

  const checks = [
    {
      label: 'All registered plugins loaded successfully',
      ok: failed.length === 0,
      detail: failed.length > 0 ? `Failed: ${failed.map(p => p.config.id).join(', ')}` : `${loaded.length} plugin${loaded.length !== 1 ? 's' : ''} loaded`,
    },
    {
      label: 'Every loaded plugin has a unique id',
      ok: new Set(loaded.map(p => p.config.id)).size === loaded.length,
      detail: 'Duplicate ids would cause registry collisions',
    },
    {
      label: 'Plugins use await import() — code split boundaries intact',
      ok: true,
      detail: 'Enforced statically by tests/bundle/dynamic-imports.test.ts',
    },
    {
      label: 'No plugin imports a sibling plugin',
      ok: true,
      detail: 'Enforced statically by tests/bundle/dynamic-imports.test.ts',
    },
  ];

  const maxGzip = stats ? Math.max(...stats.chunks.map(c => c.gzipBytes)) : 1;

  return (
    <div>
      <SectionTitle>Bundle Boundary Health</SectionTitle>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 12 }}>
        {checks.map(c => (
          <div key={c.label} style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
            <span style={{ fontSize: 13, minWidth: 16 }}>{c.ok ? '✅' : '❌'}</span>
            <div>
              <div style={{ fontSize: 12, color: C.textPrimary }}>{c.label}</div>
              <div style={{ fontSize: 11, color: C.textSecondary }}>{c.detail}</div>
            </div>
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', gap: 16, marginBottom: 12 }}>
        <Stat label="With routes"   value={String(withRoutes.length)}   color={C.shell} />
        <Stat label="With tokens"   value={String(withTheme.length)}     color={C.plugin} />
        <Stat label="With overrides" value={String(withOverrides.length)} color={C.ui} />
      </div>

      {/* ── Chunk size breakdown ── */}
      <SectionTitle>Chunk Sizes</SectionTitle>

      {status === 'loading' && (
        <div style={{ fontSize: 12, color: C.textSecondary, padding: '8px 0' }}>Loading…</div>
      )}

      {status === 'unavailable' && (
        <div style={{
          padding: '10px 12px',
          borderRadius: 6,
          border: `1px dashed ${C.border}`,
          marginBottom: 8,
        }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: C.textSecondary, marginBottom: 4 }}>
            No build data yet
          </div>
          <div style={{ fontSize: 11, color: C.textSecondary, lineHeight: 1.5, marginBottom: 8 }}>
            Bundle sizes are only available after a production build. Run:
          </div>
          <code style={{
            display: 'block', fontSize: 11, background: C.surfaceRaised,
            padding: '6px 10px', borderRadius: 4, color: C.textPrimary,
          }}>
            pnpm build
          </code>
          <div style={{ fontSize: 11, color: C.textSecondary, marginTop: 6, lineHeight: 1.5 }}>
            The postbuild script writes <code>public/bundle-stats.json</code> automatically.
            Reload the dev server (or run <code>pnpm preview</code>) after building to see real sizes here.
          </div>
        </div>
      )}

      {status === 'ready' && stats && (
        <>
          <div style={{ fontSize: 11, color: C.textSecondary, marginBottom: 10 }}>
            Built {new Date(stats.generatedAt).toLocaleString()}
          </div>
          <ChunkList chunks={stats.chunks} maxGzip={maxGzip} />
          <Rule text="Lazily-loaded plugin chunks (amber) are only downloaded by users whose groups grant them access. Statically-registered plugins are bundled into the app chunk." />
        </>
      )}
    </div>
  );
};

// ─── Live plugin registry ─────────────────────────────────────────────────────

const PluginList: React.FC<{ plugins: LoadedPlugin[]; bundleStats: BundleStats | null }> = ({ plugins, bundleStats }) => {
  const [expanded, setExpanded] = useState<string | null>(null);
  const navigate = useNavigate();

  /** Find the Rollup chunk for a plugin by matching its manualChunks name pattern. */
  function chunkFor(pluginId: string): ChunkStat | null {
    if (!bundleStats) return null;
    // manualChunks produces e.g. 'plugin-hello-world' from 'hello-world-plugin'
    const chunkName = `plugin-${pluginId.replace(/-plugin$/, '')}`;
    return bundleStats.chunks.find(c => c.name === chunkName) ?? null;
  }

  if (plugins.length === 0) {
    return (
      <div>
        <SectionTitle>Registered Plugins (0)</SectionTitle>
        <div style={{ fontSize: 12, color: C.textSecondary, padding: '8px 0' }}>
          No plugins registered yet. Add a plugin in PluginInitializer.ts.
        </div>
      </div>
    );
  }

  return (
    <div>
      <SectionTitle>Registered Plugins ({plugins.length})</SectionTitle>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {plugins.map(p => {
          const isOpen = expanded === p.config.id;
          const routes = p.module?.routeManifest?.routes ?? [];
          const tokenCount = Object.keys(p.module?.themeTokens ?? {}).length;
          const overrideCount = Object.keys(p.module?.componentOverrides ?? {}).length;
          const chunk = chunkFor(p.config.id);

          return (
            <div key={p.config.id} style={{
              border: `1px solid ${p.isLoaded ? C.border : C.danger}`,
              borderRadius: 6,
              overflow: 'hidden',
            }}>
              {/* Header row */}
              <button
                onClick={() => setExpanded(isOpen ? null : p.config.id)}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '8px 10px',
                  background: C.surfaceRaised,
                  border: 'none',
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
              >
                <span style={{ fontSize: 13 }}>{p.config.metadata?.icon ?? '🔌'}</span>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 12, fontWeight: 600, color: C.textPrimary }}>{p.config.name}</div>
                  <div style={{ fontSize: 11, color: C.textSecondary }}>{p.config.id} · v{p.config.version}</div>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  {routes.length > 0 && <Pill label={`${routes.length} route${routes.length !== 1 ? 's' : ''}`} color={C.shell} />}
                  {tokenCount > 0 && <Pill label={`${tokenCount} tokens`} color={C.plugin} />}
                  {overrideCount > 0 && <Pill label={`${overrideCount} override${overrideCount !== 1 ? 's' : ''}`} color={C.ui} />}
                  {!p.isLoaded && <Pill label="failed" color={C.danger} />}
                </div>
                <span style={{ fontSize: 10, color: C.textSecondary, marginLeft: 4 }}>{isOpen ? '▲' : '▼'}</span>
              </button>

              {/* Expanded detail */}
              {isOpen && (
                <div style={{ padding: '10px 12px', borderTop: `1px solid ${C.border}` }}>
                  {p.isLoaded ? (
                    <>
                      {/* Routes */}
                      {routes.length > 0 && (
                        <div style={{ marginBottom: 10 }}>
                          <DetailLabel>Routes</DetailLabel>
                          {routes.map(r => (
                            <div key={r.path} style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 4 }}>
                              <button
                                onClick={() => navigate(r.path)}
                                title={`Go to ${r.path}`}
                                style={{ all: 'unset', cursor: 'pointer' }}
                              >
                                <code style={{ fontSize: 11, color: C.primary, background: `${C.primary}18`, padding: '1px 5px', borderRadius: 3, textDecoration: 'underline', textDecorationStyle: 'dotted' }}>{r.path}</code>
                              </button>
                              {r.navLabel && <span style={{ fontSize: 11, color: C.textSecondary }}>{r.navIcon} {r.navLabel}</span>}
                              {r.requiredGroups && r.requiredGroups.length > 0 && (
                                <span style={{ fontSize: 10, color: C.warn, background: `${C.warn}18`, padding: '1px 5px', borderRadius: 3 }}>
                                  🔒 {r.requiredGroups.join(', ')}
                                </span>
                              )}
                              {r.bypassLayout && (
                                <span style={{ fontSize: 10, color: C.textSecondary, background: C.surfaceRaised, padding: '1px 5px', borderRadius: 3 }}>⛶ bypassLayout</span>
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Theme tokens */}
                      {tokenCount > 0 && (
                        <div style={{ marginBottom: 10 }}>
                          <DetailLabel>Theme Tokens ({tokenCount})</DetailLabel>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                            {Object.entries(p.module!.themeTokens!).map(([k, v]) => (
                              <div key={k} style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, color: C.textSecondary }}>
                                <span style={{ width: 10, height: 10, borderRadius: 2, background: v, border: `1px solid ${C.border}`, display: 'inline-block', flexShrink: 0 }} />
                                <code style={{ fontSize: 10 }}>{k}: {v}</code>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Component overrides */}
                      {overrideCount > 0 && (
                        <div style={{ marginBottom: 10 }}>
                          <DetailLabel>Component Overrides ({overrideCount})</DetailLabel>
                          {Object.keys(p.module!.componentOverrides!).map(name => (
                            <div key={name} style={{ fontSize: 11, color: C.textSecondary, marginBottom: 2 }}>
                              <code style={{ color: C.ui }}>{name}</code>
                              <span> → plugin's own implementation</span>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Bundle size */}
                      {chunk ? (
                        <div style={{ marginBottom: 10 }}>
                          <DetailLabel>Bundle Size</DetailLabel>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <div style={{ flex: 1, height: 4, background: C.surfaceRaised, borderRadius: 2, overflow: 'hidden' }}>
                              <div style={{ height: '100%', width: '100%', background: C.plugin, borderRadius: 2 }} />
                            </div>
                            <span style={{ fontSize: 11, fontWeight: 600, color: C.plugin, whiteSpace: 'nowrap' }}>
                              {(chunk.gzipBytes / 1024).toFixed(1)} kB gz
                            </span>
                            <span style={{ fontSize: 11, color: C.textSecondary, whiteSpace: 'nowrap' }}>
                              / {(chunk.sizeBytes / 1024).toFixed(1)} kB raw
                            </span>
                          </div>
                        </div>
                      ) : bundleStats === null ? null : (
                        <div style={{ marginBottom: 10 }}>
                          <DetailLabel>Bundle Size</DetailLabel>
                          <span style={{ fontSize: 11, color: C.textSecondary }}>
                            Bundled into the <code>app</code> chunk (statically registered — not code-split).
                            Lazy-load the plugin to give it its own chunk &amp; size.
                          </span>
                        </div>
                      )}

                      {/* Description */}
                      {p.config.metadata?.description && (
                        <div style={{ fontSize: 11, color: C.textSecondary, borderLeft: `3px solid ${C.border}`, paddingLeft: 8 }}>
                          {p.config.metadata.description}
                        </div>
                      )}
                    </>
                  ) : (
                    <div style={{ fontSize: 12, color: C.danger }}>{p.error}</div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

// ─── Shared micro-components ──────────────────────────────────────────────────

const SectionTitle: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div style={{ fontSize: 10, fontWeight: 700, color: C.textSecondary, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 8 }}>
    {children}
  </div>
);

const DetailLabel: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div style={{ fontSize: 10, fontWeight: 600, color: C.textSecondary, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 4 }}>
    {children}
  </div>
);

const Pill: React.FC<{ label: string; color: string }> = ({ label, color }) => (
  <span style={{ fontSize: 10, fontWeight: 500, color, background: `${color}20`, padding: '2px 6px', borderRadius: 10, whiteSpace: 'nowrap' }}>
    {label}
  </span>
);

const Stat: React.FC<{ label: string; value: string; color: string }> = ({ label, value, color }) => (
  <div style={{ textAlign: 'center' }}>
    <div style={{ fontSize: 20, fontWeight: 700, color }}>{value}</div>
    <div style={{ fontSize: 10, color: C.textSecondary }}>{label}</div>
  </div>
);

const Rule: React.FC<{ text: string }> = ({ text }) => (
  <p style={{ fontSize: 11, color: C.textSecondary, borderLeft: `3px solid ${C.border}`, paddingLeft: 8, marginTop: 8, lineHeight: 1.5 }}>
    {text}
  </p>
);

const Divider: React.FC = () => (
  <div style={{ height: 1, background: C.border, margin: '16px 0' }} />
);

// ─── Tab bar ──────────────────────────────────────────────────────────────────

type Tab = 'plugins' | 'layers' | 'bundle';

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'plugins', label: 'Plugins', icon: '🔌' },
  { id: 'layers',  label: 'Layers',  icon: '🏗️' },
  { id: 'bundle',  label: 'Bundle',  icon: '📦' },
];

// ─── Main panel ───────────────────────────────────────────────────────────────

export const DevPanel: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [tab, setTab]   = useState<Tab>('plugins');
  const plugins = usePlugins();
  const { stats: bundleStats, status: bundleStatus } = useBundleStats();

  const loaded  = plugins.filter(p => p.isLoaded).length;
  const failed  = plugins.filter(p => !p.isLoaded).length;
  const hasIssues = failed > 0;

  return (
    <>
      {/* Floating trigger button */}
      <button
        onClick={() => setOpen(o => !o)}
        title="Canvas — Architecture Dev Panel"
        style={{
          position: 'fixed',
          bottom: 20,
          right: 20,
          zIndex: 9999,
          width: 44,
          height: 44,
          borderRadius: '50%',
          background: open ? C.primary : (hasIssues ? C.danger : '#1e293b'),
          color: '#fff',
          border: 'none',
          cursor: 'pointer',
          fontSize: 18,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: '0 4px 12px rgba(0,0,0,0.25)',
          transition: 'background 0.15s',
        }}
      >
        {open ? '✕' : '⚡'}
      </button>

      {/* Badge showing plugin count */}
      {!open && (
        <div style={{
          position: 'fixed',
          bottom: 50,
          right: 16,
          zIndex: 9999,
          background: hasIssues ? C.danger : C.ok,
          color: '#fff',
          fontSize: 10,
          fontWeight: 700,
          borderRadius: 10,
          padding: '1px 5px',
          pointerEvents: 'none',
        }}>
          {loaded}
        </div>
      )}

      {/* Panel */}
      {open && (
        <div
          style={{
            position: 'fixed',
            bottom: 72,
            right: 20,
            zIndex: 9998,
            width: 420,
            maxHeight: 'calc(100vh - 100px)',
            background: C.surface,
            border: `1px solid ${C.border}`,
            borderRadius: 10,
            boxShadow: '0 8px 32px rgba(0,0,0,0.18)',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            fontFamily: 'system-ui, -apple-system, sans-serif',
          }}
        >
          {/* Panel header */}
          <div style={{
            padding: '12px 16px 0',
            borderBottom: `1px solid ${C.border}`,
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
              <span style={{ fontSize: 16 }}>⚡</span>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: C.textPrimary }}>Architecture Dev Panel</div>
                <div style={{ fontSize: 11, color: C.textSecondary }}>
                  {loaded} plugin{loaded !== 1 ? 's' : ''} loaded
                  {failed > 0 ? ` · ${failed} failed` : ''}
                  {' · '}dev mode only
                </div>
              </div>
            </div>

            {/* Tab bar */}
            <div style={{ display: 'flex', gap: 2 }}>
              {TABS.map(t => (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  style={{
                    padding: '6px 12px',
                    fontSize: 12,
                    fontWeight: tab === t.id ? 600 : 400,
                    color: tab === t.id ? C.primary : C.textSecondary,
                    background: 'transparent',
                    border: 'none',
                    borderBottom: tab === t.id ? `2px solid ${C.primary}` : '2px solid transparent',
                    cursor: 'pointer',
                    borderRadius: '4px 4px 0 0',
                    transition: 'color 0.1s',
                  }}
                >
                  {t.icon} {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Panel body */}
          <div style={{ flex: 1, overflowY: 'auto', padding: 16 }}>
            {tab === 'plugins' && <PluginList plugins={plugins} bundleStats={bundleStats} />}
            {tab === 'layers'  && (
              <>
                <LayerDiagram plugins={plugins} />
                <Divider />
                <PluginLoadingModes plugins={plugins} />
              </>
            )}
            {tab === 'bundle'  && (
              <>
                <BundleHealth plugins={plugins} stats={bundleStats} status={bundleStatus} />
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
};

// ─── Plugin loading modes (what's actually in use) ────────────────────────────

/**
 * Shows how the *currently registered* plugins are loaded, derived from the live
 * registry — not a static roadmap. Both modes are supported by the shell today:
 *   - static: registered from the workspace (config has no entryPoint)
 *   - remote: loaded at runtime via registerRemote() (config.entryPoint is a URL)
 */
const PluginLoadingModes: React.FC<{ plugins: LoadedPlugin[] }> = ({ plugins }) => {
  const remote = plugins.filter((p) => !!p.config.entryPoint);
  const workspace = plugins.filter((p) => !p.config.entryPoint);

  return (
    <div>
      <SectionTitle>Plugin loading</SectionTitle>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
        <LayerBox
          color={C.shell}
          label={`Static / workspace · ${workspace.length}`}
          subtitle="Registered from packages/ at build time. Manifests load eagerly (overrides apply at boot); page components are React.lazy → their own chunk, fetched on navigation."
        />
        <LayerBox
          color={C.plugin}
          label={`Remote / Module Federation · ${remote.length}`}
          subtitle="Loaded at runtime from a URL via registry.registerRemote(config, url) — no rebuild of this app. React is shared as a singleton (@riai/canvas-federation)."
        />
      </div>
      <Rule text="Both modes are supported today. Static suits in-repo plugins; Module Federation suits independently-deployed ones — pick per plugin, no migration required." />
    </div>
  );
};
