import { describe, expect, it } from 'vitest';

import { getRoleByEmail } from '../../src/utils/userRoles';

const DEFAULT_ROLE = 'Client Account Lead';

describe('getRoleByEmail', () => {
  it('returns the default role when email is missing', () => {
    expect(getRoleByEmail(null)).toBe(DEFAULT_ROLE);
    expect(getRoleByEmail(undefined)).toBe(DEFAULT_ROLE);
    expect(getRoleByEmail('')).toBe(DEFAULT_ROLE);
  });

  it('returns the default role for any email, including formerly mapped users', () => {
    expect(getRoleByEmail('julie.sweet@accenture.com')).toBe(DEFAULT_ROLE);
    expect(getRoleByEmail('someone@example.com')).toBe(DEFAULT_ROLE);
  });
});
