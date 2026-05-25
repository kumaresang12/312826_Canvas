import { describe, expect, it } from 'vitest';

import { formatBudgetAmount } from '../../src/utils/briefView';

describe('formatBudgetAmount', () => {
  it('formats GBP with a pound symbol', () => {
    expect(formatBudgetAmount(400000, 'GBP')).toContain('£');
  });

  it('does not format USD with a pound symbol', () => {
    const formatted = formatBudgetAmount(400000, 'USD');

    expect(formatted).toContain('400,000');
    expect(formatted).not.toContain('£');
  });
});
