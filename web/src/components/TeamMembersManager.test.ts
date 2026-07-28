import { describe, expect, it } from 'vitest';

import {
  formatProjectRoleLabel,
  getAssignableProjectRoleNames,
} from './teamMembersRoleUtils';

describe('TeamMembersManager role helpers', () => {
  it('does not allow project owners to assign owner from the dropdown', () => {
    expect(getAssignableProjectRoleNames('owner')).toEqual([
      'editor',
      'member',
    ]);
  });

  it('limits editors to editor and member roles', () => {
    expect(getAssignableProjectRoleNames('editor')).toEqual([
      'editor',
      'member',
    ]);
  });

  it('limits members to member only', () => {
    expect(getAssignableProjectRoleNames('member')).toEqual(['member']);
  });

  it('renders capability descriptions in role labels', () => {
    expect(
      formatProjectRoleLabel('owner', 'Full control over the project'),
    ).toBe('Owner - Full control over the project');
  });

  it('falls back to a simple title case label without a description', () => {
    expect(formatProjectRoleLabel('editor')).toBe('Editor');
  });
});