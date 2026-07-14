import React from 'react';
import type { Meta } from '@storybook/react';
// Data-driven from the Figma-generated CSS (the source of truth). Whatever tokens
// Tokens Studio pushes → build:tokens emits → these stories render, with Figma's
// exact names. No hand-maintained token lists to drift.
// See spec/design-tokens-figma-pipeline.md.
import primitivesCss from '../../styles/generated/primitives-reinvention.css?raw';
import semanticCss from '../../styles/generated/semantic-light.css?raw';

const meta: Meta = {
  title: 'Foundation/Color Tokens',
  parameters: { layout: 'padded' },
};

export default meta;

// ─── parse generated CSS → token names ───────────────────────────────────────

/** Extract declared `--color-*` custom-property names (ignores var() refs & comments). */
function colorVars(css: string): string[] {
  return [...css.matchAll(/(--color-[a-z0-9_-]+)\s*:/g)].map((m) => m[1]);
}

/** Primitives → scales keyed by name (neutral, brand, red, …) + base colours. */
function primitiveScales() {
  const scales: Record<string, { shade: number; cssVar: string }[]> = {};
  const base: { label: string; cssVar: string }[] = [];
  for (const cssVar of colorVars(primitivesCss)) {
    const rest = cssVar.replace('--color-', '');
    const m = rest.match(/^(.*)-(\d+)$/);
    if (m) (scales[m[1]] ??= []).push({ shade: Number(m[2]), cssVar });
    else base.push({ label: rest, cssVar });
  }
  Object.values(scales).forEach((s) => s.sort((a, b) => a.shade - b.shade));
  const preferred = ['neutral', 'neutral-alpha', 'brand'];
  const names = Object.keys(scales).sort(
    (a, b) => (preferred.indexOf(a) + 1 || 99) - (preferred.indexOf(b) + 1 || 99) || a.localeCompare(b),
  );
  return { scales, names, base };
}

/** Semantics → groups keyed by first segment (text, bg, fg, border, utility, …). */
function semanticGroups() {
  const groups: Record<string, string[]> = {};
  for (const cssVar of colorVars(semanticCss)) {
    const g = cssVar.replace('--color-', '').split('-')[0];
    (groups[g] ??= []).push(cssVar);
  }
  const preferred = ['text', 'fg', 'bg', 'border', 'utility'];
  const names = Object.keys(groups).sort(
    (a, b) => (preferred.indexOf(a) + 1 || 99) - (preferred.indexOf(b) + 1 || 99) || a.localeCompare(b),
  );
  return { groups, names };
}

// ─── presentational bits ─────────────────────────────────────────────────────

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div style={{ marginBottom: 36 }}>
    <h2
      style={{
        fontSize: 11,
        fontWeight: 700,
        letterSpacing: '0.08em',
        textTransform: 'uppercase',
        color: 'var(--color-text-tertiary)',
        marginBottom: 14,
      }}
    >
      {title}
    </h2>
    {children}
  </div>
);

const Swatch = ({ cssVar, label }: { cssVar: string; label: string }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 5, minWidth: 52 }}>
    <div
      style={{
        height: 44,
        borderRadius: 'var(--radius-sm, 6px)',
        background: `var(${cssVar})`,
        border: '1px solid var(--color-border-secondary)',
      }}
      title={cssVar}
    />
    <span style={{ fontSize: 9.5, color: 'var(--color-text-tertiary)', fontFamily: 'monospace', lineHeight: 1.3 }}>
      {label}
    </span>
  </div>
);

const Row = ({ children }: { children: React.ReactNode }) => (
  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{children}</div>
);

const Intro = ({ children }: { children: React.ReactNode }) => (
  <p style={{ fontSize: 13, color: 'var(--color-text-secondary)', maxWidth: 680, lineHeight: 1.6, marginBottom: 24 }}>
    {children}
  </p>
);

// ─── Primitive palettes ───────────────────────────────────────────────────────

export const Primitives = {
  name: 'Primitive Palettes',
  render: () => {
    const { scales, names, base } = primitiveScales();
    return (
      <div>
        <Intro>
          Raw palette from Figma (<code>riai-framework/tokens/primitives/</code>), scoped to{' '}
          <code>[data-theme]</code>. Brand + neutral shift per client theme — switch the theme/mode
          toolbar to compare. Names mirror the Untitled UI / Figma scales exactly.
        </Intro>
        <Section title="Base">
          <Row>
            {base.map(({ label, cssVar }) => (
              <Swatch key={cssVar} cssVar={cssVar} label={label} />
            ))}
          </Row>
        </Section>
        {names.map((name) => (
          <Section key={name} title={name}>
            <Row>
              {scales[name].map(({ shade, cssVar }) => (
                <Swatch key={cssVar} cssVar={cssVar} label={String(shade)} />
              ))}
            </Row>
          </Section>
        ))}
      </div>
    );
  },
};

// ─── Semantic tokens ───────────────────────────────────────────────────────────

export const Semantic = {
  name: 'Semantic Tokens',
  render: () => {
    const { groups, names } = semanticGroups();
    return (
      <div>
        <Intro>
          Semantic tokens from Figma (<code>tokens/semantic/light.json</code>). Each resolves to a{' '}
          <code>var(--color-…)</code> primitive, so they re-map automatically per theme + mode. These
          are the names components should consume (grouped by Figma prefix).
        </Intro>
        {names.map((group) => (
          <Section key={group} title={`${group} (${groups[group].length})`}>
            <Row>
              {groups[group].map((cssVar) => (
                <Swatch key={cssVar} cssVar={cssVar} label={cssVar.replace('--color-', '')} />
              ))}
            </Row>
          </Section>
        ))}
      </div>
    );
  },
};
