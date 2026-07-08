import React from 'react';
import type { Meta } from '@storybook/react';
import { ThemeProvider, useTheme } from '../../theme';
import { generateTheme } from '../../theme/generateTheme';

const meta: Meta = {
  title: 'Foundation/Custom Themes',
  parameters: { layout: 'padded' },
};

export default meta;

// ─── Violet demo palette ──────────────────────────────────────────────────────
// A purple/violet brand ramp used as the inline "custom" theme so the switch is
// visually obvious against the default teal Reinvention brand.

const VIOLET_TOKENS = {
  color: {
    brand: {
      25:  { $type: 'color', $value: '#faf5ff' },
      50:  { $type: 'color', $value: '#f3e8ff' },
      100: { $type: 'color', $value: '#e9d5ff' },
      200: { $type: 'color', $value: '#d8b4fe' },
      300: { $type: 'color', $value: '#c084fc' },
      400: { $type: 'color', $value: '#a855f7' },
      500: { $type: 'color', $value: '#9333ea' },
      600: { $type: 'color', $value: '#7c3aed' },
      700: { $type: 'color', $value: '#6d28d9' },
      800: { $type: 'color', $value: '#5b21b6' },
      900: { $type: 'color', $value: '#4c1d95' },
      950: { $type: 'color', $value: '#2e1065' },
    },
  },
};

// Compiled once at module level — pure function, no side effects.
const violetTheme = generateTheme('violet', VIOLET_TOKENS, {
  name: 'Violet (Custom)',
  defaultMode: 'light',
});

// ─── Shared style helpers ─────────────────────────────────────────────────────

const sectionLabel: React.CSSProperties = {
  fontSize: 11,
  fontWeight: 700,
  letterSpacing: '0.08em',
  textTransform: 'uppercase',
  color: 'var(--color-text-tertiary)',
  marginBottom: 10,
};

const card: React.CSSProperties = {
  background: 'var(--color-bg-primary)',
  border: '1px solid var(--color-border-secondary)',
  borderRadius: 12,
  padding: '20px 24px',
};

// ─── Inner demo component (must live inside ThemeProvider to call useTheme) ───

function ThemeDemo() {
  const { theme, setTheme } = useTheme();
  const isViolet = theme.id === 'violet';

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 28,
        maxWidth: 680,
        color: 'var(--color-text-primary)',
        fontFamily: 'inherit',
      }}
    >
      {/* ── Controls ── */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
        <div
          role="button"
          tabIndex={0}
          onClick={() => setTheme(isViolet ? 'reinvention' : 'violet')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setTheme(isViolet ? 'reinvention' : 'violet');
            }
          }}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            padding: '9px 18px',
            borderRadius: 8,
            border: 'none',
            cursor: 'pointer',
            background: 'var(--color-bg-brand-solid)',
            color: 'var(--color-fg-brand-primary)',
            fontWeight: 600,
            fontSize: 13,
            userSelect: 'none',
            transition: 'opacity 0.15s',
          }}
        >
          {isViolet ? 'Switch to Reinvention' : 'Switch to Violet (custom)'}
        </div>
        <span style={{ fontSize: 13, color: 'var(--color-text-primary)' }}>
          Active theme:{' '}
          <strong
            style={{
              fontFamily: 'monospace',
              fontWeight: 600,
              color: 'var(--color-bg-brand-solid)',
            }}
          >
            {theme.name}
          </strong>
          {isViolet && (
            <span
              style={{
                marginLeft: 10,
                fontSize: 11,
                color: 'var(--color-text-tertiary)',
                fontStyle: 'italic',
              }}
            >
              injected at runtime via customThemes
            </span>
          )}
        </span>
      </div>

      {/* ── Brand CTA ── */}
      <div style={card}>
        <p style={sectionLabel}>Brand CTA — var(--color-bg-brand-solid)</p>
        <div
          style={{
            padding: '11px 22px',
            borderRadius: 8,
            background: 'var(--color-bg-brand-solid)',
            color: 'var(--color-fg-brand-primary)',
            fontWeight: 600,
            fontSize: 14,
            display: 'inline-block',
            cursor: 'pointer',
          }}
        >
          Get started
        </div>
      </div>

      {/* ── Brand-600 swatch ── */}
      <div style={card}>
        <p style={sectionLabel}>Brand 600 — var(--color-brand-600)</p>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: 8,
              background: 'var(--color-brand-600)',
              border: '1px solid var(--color-border-secondary)',
              flexShrink: 0,
            }}
          />
          <span
            style={{
              fontSize: 12,
              fontFamily: 'monospace',
              color: 'var(--color-text-primary)',
            }}
          >
            {isViolet ? '#7c3aed' : 'Reinvention teal'}
          </span>
        </div>
      </div>

      {/* ── Full brand ramp ── */}
      <div style={card}>
        <p style={sectionLabel}>Full brand ramp — var(--color-brand-*)</p>
        <div style={{ display: 'flex', gap: 4 }}>
          {[25, 50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950].map((shade) => (
            <div
              key={shade}
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 5,
              }}
            >
              <div
                title={`--color-brand-${shade}`}
                style={{
                  width: '100%',
                  height: 32,
                  borderRadius: 4,
                  background: `var(--color-brand-${shade})`,
                  border: shade <= 100 ? '1px solid var(--color-border-secondary)' : 'none',
                }}
              />
              <span
                style={{
                  fontSize: 9,
                  color: 'var(--color-text-tertiary)',
                  fontFamily: 'monospace',
                }}
              >
                {shade}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* ── Gradient swatch ── */}
      <div style={card}>
        <p style={sectionLabel}>
          Gradient — var(--color-fg-brand-primary) overlay on brand-400 → brand-700
        </p>
        <div
          style={{
            height: 80,
            borderRadius: 8,
            background:
              'linear-gradient(135deg, var(--color-brand-400), var(--color-brand-700))',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <span
            style={{
              color: 'var(--color-fg-brand-primary)',
              fontWeight: 700,
              fontSize: 14,
              letterSpacing: '0.04em',
            }}
          >
            Brand gradient
          </span>
        </div>
      </div>
    </div>
  );
}

// ─── Story: BringYourOwnTheme ─────────────────────────────────────────────────

export const BringYourOwnTheme = {
  name: 'Bring Your Own Theme',
  render: () => (
    <ThemeProvider initialTheme="violet" customThemes={[violetTheme]}>
      <ThemeDemo />
    </ThemeProvider>
  ),
};

// ─── Story: TokenFormat ───────────────────────────────────────────────────────

const MINIMAL_TOKEN_JSON = JSON.stringify(
  {
    color: {
      brand: {
        25:  { $type: 'color', $value: '#faf5ff' },
        50:  { $type: 'color', $value: '#f3e8ff' },
        100: { $type: 'color', $value: '#e9d5ff' },
        200: { $type: 'color', $value: '#d8b4fe' },
        300: { $type: 'color', $value: '#c084fc' },
        400: { $type: 'color', $value: '#a855f7' },
        500: { $type: 'color', $value: '#9333ea' },
        600: { $type: 'color', $value: '#7c3aed' },
        700: { $type: 'color', $value: '#6d28d9' },
        800: { $type: 'color', $value: '#5b21b6' },
        900: { $type: 'color', $value: '#4c1d95' },
        950: { $type: 'color', $value: '#2e1065' },
      },
      neutral: {
        25:  { $type: 'color', $value: '#fcfaff' },
        50:  { $type: 'color', $value: '#f9f5ff' },
        100: { $type: 'color', $value: '#ede9fe' },
        200: { $type: 'color', $value: '#ddd6fe' },
        300: { $type: 'color', $value: '#c4b5fd' },
        400: { $type: 'color', $value: '#a78bfa' },
        500: { $type: 'color', $value: '#8b5cf6' },
        600: { $type: 'color', $value: '#7c3aed' },
        700: { $type: 'color', $value: '#6d28d9' },
        800: { $type: 'color', $value: '#4c1d95' },
        900: { $type: 'color', $value: '#2e1065' },
        950: { $type: 'color', $value: '#1a0840' },
      },
    },
  },
  null,
  2,
);

const USAGE_SNIPPET = `import myTokens from './my-client.tokens.json';
import { generateTheme, ThemeProvider } from '@riai/canvas-ui';

// Compiled once — pure, no side effects.
const myTheme = generateTheme('my-client', myTokens, {
  name: 'My Client',
  defaultMode: 'light',
});

export function App() {
  return (
    // customThemes injects [data-theme="my-client"] { … } into <head>.
    // Built-in themes (reinvention, accenture) need nothing here.
    <ThemeProvider initialTheme="my-client" customThemes={[myTheme]}>
      <YourApp />
    </ThemeProvider>
  );
}`;

const codeBlock = (title: string, content: string) => (
  <div
    style={{
      background: 'var(--color-bg-primary)',
      border: '1px solid var(--color-border-secondary)',
      borderRadius: 10,
      overflow: 'hidden',
      marginBottom: 24,
    }}
  >
    <div
      style={{
        padding: '7px 16px',
        borderBottom: '1px solid var(--color-border-secondary)',
        fontSize: 11,
        fontWeight: 700,
        letterSpacing: '0.07em',
        textTransform: 'uppercase',
        color: 'var(--color-text-tertiary)',
      }}
    >
      {title}
    </div>
    <pre
      style={{
        margin: 0,
        padding: '16px 20px',
        fontSize: 12,
        lineHeight: 1.65,
        color: 'var(--color-text-primary)',
        fontFamily: "'Fira Code', 'Cascadia Code', 'Consolas', monospace",
        overflowX: 'auto',
        whiteSpace: 'pre',
      }}
    >
      {content}
    </pre>
  </div>
);

export const TokenFormat = {
  name: 'Token Format',
  render: () => (
    <div style={{ maxWidth: 720, color: 'var(--color-text-primary)', fontFamily: 'inherit' }}>
      <p
        style={{
          fontSize: 13,
          color: 'var(--color-text-tertiary)',
          lineHeight: 1.65,
          maxWidth: 640,
          marginBottom: 28,
        }}
      >
        A consumer supplies a flat{' '}
        <a
          href="https://design-tokens.github.io/community-group/format/"
          target="_blank"
          rel="noreferrer"
          style={{ color: 'var(--color-bg-brand-solid)' }}
        >
          DTCG-format
        </a>{' '}
        JSON with a <strong>brand ramp</strong> and optionally a <strong>neutral ramp</strong>.{' '}
        <code style={{ fontFamily: 'monospace', fontSize: 12 }}>generateTheme</code> compiles
        this into a <code style={{ fontFamily: 'monospace', fontSize: 12 }}>[data-theme=&quot;id&quot;] {'{ … }'}</code>{' '}
        CSS block that overrides the primitive layer. The semantic layer —{' '}
        <code style={{ fontFamily: 'monospace', fontSize: 12 }}>--color-bg-brand-solid</code>,{' '}
        <code style={{ fontFamily: 'monospace', fontSize: 12 }}>--color-fg-brand-primary</code>,
        etc. — is universal and already ships in{' '}
        <code style={{ fontFamily: 'monospace', fontSize: 12 }}>@riai/canvas-ui</code>; it
        re-resolves through the new primitives automatically. Client token files are{' '}
        <strong>never bundled</strong> into the library.
      </p>

      {codeBlock('my-client.tokens.json — minimal DTCG primitive palette', MINIMAL_TOKEN_JSON)}
      {codeBlock('app entry — wiring the theme at runtime', USAGE_SNIPPET)}

      <div
        style={{
          padding: '14px 18px',
          borderRadius: 10,
          border: '1px solid var(--color-border-secondary)',
          background: 'var(--color-bg-primary)',
          fontSize: 12,
          color: 'var(--color-text-tertiary)',
          lineHeight: 1.6,
        }}
      >
        <strong style={{ color: 'var(--color-text-primary)', display: 'block', marginBottom: 6 }}>
          Key points
        </strong>
        <ul style={{ paddingLeft: 18, margin: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
          <li>
            Token keys become CSS variable names: <code>color.brand.600</code> →{' '}
            <code>--color-brand-600</code>
          </li>
          <li>
            References like <code>{'{color.brand.600}'}</code> become{' '}
            <code>var(--color-brand-600)</code>
          </li>
          <li>
            Only the primitives layer needs supplying — semantic and dimension tokens are
            universal
          </li>
          <li>
            Multiple custom themes can coexist; pass them all in the{' '}
            <code>customThemes</code> array
          </li>
          <li>
            <code>ThemeProvider</code> sets <code>data-theme</code> on{' '}
            <code>&lt;html&gt;</code>; the CSS cascade handles the rest
          </li>
        </ul>
      </div>
    </div>
  ),
};
