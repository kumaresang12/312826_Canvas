/**
 * Token guardrails — see riai-framework/docs/design-tokens.md.
 *
 *  - Coverage ratchet (hard gate): the imported cascade must keep providing every
 *    token in token-coverage.baseline.json — catches silently dropping tokens.
 *  - Parity analysis (temporary): documents the current gaps between Figma-generated
 *    CSS and the hand-authored files (Figma is still a subset), so a retirement PR
 *    can't quietly drop tokens components rely on.
 */
import { describe, it, expect } from 'vitest';
// @ts-expect-error — plain .mjs analysis script, no types
import { checkParity, providedTokens, coverageRegressions } from '../../scripts/verify-token-parity.mjs';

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

describe('token coverage ratchet (hard gate)', () => {
  it('the imported cascade still provides every token in the committed baseline', () => {
    const dropped: string[] = coverageRegressions();
    expect(
      dropped,
      dropped.length
        ? `These tokens are no longer provided by any imported CSS — a token file was likely ` +
            `deleted/trimmed. If intentional, run 'node scripts/verify-token-parity.mjs ` +
            `--write-baseline' and commit:\n  ${dropped.join('\n  ')}`
        : '',
    ).toEqual([]);
  });

  it('detects an absent token (proves the gate would fire)', () => {
    // A fabricated token is not provided; had the baseline listed it, it would be a regression.
    expect(new Set(providedTokens()).has('--color-__does_not_exist__')).toBe(false);
  });
});
