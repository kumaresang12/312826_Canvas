import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { describe, it, expect } from 'vitest';
import { generateTheme } from './generateTheme';

describe('generateTheme', () => {
  it('flattens a primitives palette into a [data-theme] block with build-matching names', () => {
    const t = generateTheme('takeda', {
      color: {
        brand: { '600': { $type: 'color', $value: '#123456' } },
        white: { $type: 'color', $value: '#FFFFFF' },
        'neutral-alpha': { '50': { $type: 'color', $value: 'rgba(255, 255, 255, 0.97)' } },
      },
    });
    expect(t.id).toBe('takeda');
    expect(t.css).toContain('[data-theme="takeda"] {');
    expect(t.css).toContain('--color-brand-600: #123456;');
    expect(t.css).toContain('--color-white: #FFFFFF;');
    expect(t.css).toContain('--color-neutral-alpha-50: rgba(255, 255, 255, 0.97);');
  });

  it('converts Tokens Studio references to var()', () => {
    const t = generateTheme('x', { color: { accent: { $value: '{color.brand.600}' } } });
    expect(t.css).toContain('--color-accent: var(--color-brand-600);');
  });

  it('supports legacy Tokens Studio (value/type) leaves', () => {
    const t = generateTheme('x', { color: { y: { value: '#abcdef', type: 'color' } } });
    expect(t.css).toContain('--color-y: #abcdef;');
  });

  it('honours name / defaultMode / selector options', () => {
    const t = generateTheme('takeda', { color: { z: { $value: '#000' } } }, {
      name: 'Takeda',
      defaultMode: 'dark',
      selector: ':root',
    });
    expect(t.name).toBe('Takeda');
    expect(t.defaultMode).toBe('dark');
    expect(t.css.startsWith(':root {')).toBe(true);
  });

  it('compiles the real takeda.json client palette', () => {
    const takeda = JSON.parse(
      readFileSync(fileURLToPath(new URL('../../../../tokens/primitives/takeda.json', import.meta.url)), 'utf-8'),
    );
    const theme = generateTheme('takeda', takeda, { name: 'Takeda' });
    expect(theme.css).toContain('[data-theme="takeda"]');
    expect(theme.css).toMatch(/--color-brand-600:/);
    expect(theme.css).toMatch(/--color-neutral-900:/);
    // primitives are raw values — no unresolved {refs} and no var() indirection
    expect(theme.css).not.toMatch(/:\s*\{/);
    expect(theme.css).not.toContain('var(');
  });
});
