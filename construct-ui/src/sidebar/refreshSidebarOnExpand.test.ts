/**
 * @vitest-environment jsdom
 */
import { describe, expect, it, vi } from 'vitest';
import {
  isSidebarDomCollapsed,
  refreshSidebarListsOnExpand,
  shouldRefreshSidebarOnCollapseChange,
} from './refreshSidebarOnExpand';

describe('shouldRefreshSidebarOnCollapseChange', () => {
  it('returns true only for collapsed → expanded', () => {
    expect(shouldRefreshSidebarOnCollapseChange(true, false)).toBe(true);
  });

  it('returns false when collapsing', () => {
    expect(shouldRefreshSidebarOnCollapseChange(false, true)).toBe(false);
  });

  it('returns false when staying collapsed', () => {
    expect(shouldRefreshSidebarOnCollapseChange(true, true)).toBe(false);
  });

  it('returns false when staying expanded (incl. initial expanded mount)', () => {
    expect(shouldRefreshSidebarOnCollapseChange(false, false)).toBe(false);
  });
});

describe('isSidebarDomCollapsed', () => {
  it('reads canvas-sidebar--collapsed', () => {
    const el = document.createElement('aside');
    expect(isSidebarDomCollapsed(el)).toBe(false);
    el.classList.add('canvas-sidebar--collapsed');
    expect(isSidebarDomCollapsed(el)).toBe(true);
  });
});

describe('refreshSidebarListsOnExpand', () => {
  it('calls chats, projects, and archived (not favorites)', () => {
    const refresh = {
      chats: vi.fn(async () => undefined),
      projects: vi.fn(async () => undefined),
      archived: vi.fn(async () => undefined),
      favorites: vi.fn(async () => undefined),
    };

    refreshSidebarListsOnExpand(refresh);

    expect(refresh.chats).toHaveBeenCalledTimes(1);
    expect(refresh.projects).toHaveBeenCalledTimes(1);
    expect(refresh.archived).toHaveBeenCalledTimes(1);
    expect(refresh.favorites).not.toHaveBeenCalled();
  });
});
