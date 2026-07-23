import { describe, expect, it } from 'vitest';

import { applySecureMask, resolveSecureMask } from '../../src/chat/utils/secretMasking';

describe('secretMasking secure ids', () => {
  it('masks a detected secret and resolves it back from the vault', () => {
    const vault = new Map<string, string>();
    const input = 'password=mysecret1234';

    const { masked, newlyDetected } = applySecureMask(input, vault);

    expect(newlyDetected.length).toBe(1);
    expect(masked).not.toContain('mysecret1234');
    expect(masked).toMatch(/redacted-#[a-z0-9]{6,}/);

    const resolved = resolveSecureMask(masked, vault);
    expect(resolved).toBe(input);
  });

  it('generates distinct ids for multiple masked findings in one input', () => {
    const vault = new Map<string, string>();
    const input = 'password=alpha123456 token=beta987654';

    const { newlyDetected } = applySecureMask(input, vault);
    const ids = newlyDetected.map((entry) => entry.id);

    expect(newlyDetected.length).toBeGreaterThanOrEqual(2);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
