import { describe, expect, it } from 'vitest';

import { ACTION_NAMES, mapScopesToActions } from './actionScopeMapping';

describe('actionScopeMapping', () => {
  it('maps project.metadata.view to CAN_VIEW_PROJECT action', () => {
    const actions = mapScopesToActions(['project.metadata.view']);

    expect(actions.has(ACTION_NAMES.CAN_VIEW_PROJECT)).toBe(true);
  });

  it('maps project.create scope to CAN_CREATE_PROJECT action', () => {
    const actions = mapScopesToActions(['project.create']);

    expect(actions.has(ACTION_NAMES.CAN_CREATE_PROJECT)).toBe(true);
  });

  it('expands legacy aliases to canonical actions', () => {
    const actions = mapScopesToActions(['project.c']);

    expect(actions.has(ACTION_NAMES.CAN_CREATE_SESSION)).toBe(true);
    expect(actions.has(ACTION_NAMES.CAN_CREATE_JOURNEY)).toBe(true);
  });

  it('ignores unknown scopes safely', () => {
    const actions = mapScopesToActions(['unknown.scope.key']);

    expect(actions.size).toBe(0);
  });

  it('does not enable create project for unrelated scopes', () => {
    const actions = mapScopesToActions(['project.metadata.view']);

    expect(actions.has(ACTION_NAMES.CAN_CREATE_PROJECT)).toBe(false);
  });
});
