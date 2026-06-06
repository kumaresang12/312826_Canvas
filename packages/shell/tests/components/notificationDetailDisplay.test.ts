import { describe, expect, it } from 'vitest';

import { formatNotificationKeyDetailValue } from '../../src/components/NotificationCenter/notificationDetailDisplay';

describe('formatNotificationKeyDetailValue', () => {
  it('hides technical phase and step suffixes in the detail view', () => {
    expect(formatNotificationKeyDetailValue('Phase', 'Discover & Envision (phase-1)')).toBe('Discover & Envision');
    expect(
      formatNotificationKeyDetailValue(
        'Step',
        'Java Migration Scope & Assessment (05cdf538-9ac0-4bed-8ddd-b0444f6906d5)'
      )
    ).toBe('Java Migration Scope & Assessment');
  });

  it('preserves non-technical parenthetical content and unrelated fields', () => {
    expect(formatNotificationKeyDetailValue('Phase', 'Discover & Envision (pilot)')).toBe(
      'Discover & Envision (pilot)'
    );
    expect(formatNotificationKeyDetailValue('Project', 'OpportunityProject_1 (demo)')).toBe(
      'OpportunityProject_1 (demo)'
    );
  });
});