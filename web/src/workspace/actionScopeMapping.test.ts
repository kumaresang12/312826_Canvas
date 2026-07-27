import { describe, expect, it } from 'vitest';

import { ACTION_NAMES, mapScopesToActions } from './actionScopeMapping';

describe('actionScopeMapping', () => {
  it('maps project.create scope to CAN_CREATE_PROJECT action', () => {
    const actions = mapScopesToActions(['project.create']);

    expect(actions.has(ACTION_NAMES.CAN_CREATE_PROJECT)).toBe(true);
  });

  it('does not enable create project for unrelated scopes', () => {
    const actions = mapScopesToActions(['project.metadata.view']);

    expect(actions.has(ACTION_NAMES.CAN_CREATE_PROJECT)).toBe(false);
  });
});
