/**
 * Guards the token-parity tooling (scripts/verify-token-parity.mjs) and documents
 * the current coverage gaps between the Figma-generated CSS and the hand-authored
 * token files. See spec/design-tokens-figma-pipeline.md.
 *
 * This is NOT asserting full parity (it isn't — Figma's token set is currently a
 * subset). It proves the checker resolves var() chains correctly and pins the
 * known gaps so a retirement PR can't quietly drop tokens components rely on.
 */
import { describe, it, expect } from 'vitest';
// @ts-expect-error — plain .mjs analysis script, no types
import { checkParity } from '../../scripts/verify-token-parity.mjs';

describe('token parity (Figma-generated vs hand-authored)', () => {
  const light = checkParity({ theme: 'reinvention', mode: 'light' });

  it('resolves var() chains and reports structured coverage', () => {
    const r = light['base/semantic-light.css'];
    expect(r.total).toBeGreaterThan(0);
    expect(r.covered.length + r.mismatch.length + r.missing.length).toBe(r.total);
    // proves the resolver chases semantic → primitive var() refs to equal values
    expect(r.covered.length).toBeGreaterThan(40);
  });

  it('semantic tokens that reference shared primitives are covered', () => {
    const covered = new Set(light['base/semantic-light.css'].covered.map((x: { name: string }) => x.name));
    expect(covered.has('--color-text-primary')).toBe(true);
  });

  it('documents that generated CSS does NOT yet cover component-critical tokens (keep the files)', () => {
    const missing = new Set(light['base/semantic-light.css'].missing.map((x: { name: string }) => x.name));
    // button + disabled tokens are used by components but absent from Figma export
    expect(missing.has('--color-button-primary-bg')).toBe(true);
    expect(missing.has('--color-text-disabled')).toBe(true);

    const neutralMissing = new Set(
      light['base/neutral-palette.css'].missing.map((x: { name: string }) => x.name),
    );
    // legacy error/warning/success scales use different names than generated red/yellow/green
    expect(neutralMissing.has('--color-error-500')).toBe(true);
  });
});
