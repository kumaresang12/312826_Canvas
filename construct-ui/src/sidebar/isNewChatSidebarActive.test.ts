import { describe, expect, it } from 'vitest';
import { isNewChatSidebarActive } from './isNewChatSidebarActive';

describe('isNewChatSidebarActive', () => {
  it('is active on /home and playground', () => {
    expect(isNewChatSidebarActive('/home')).toBe(true);
    expect(isNewChatSidebarActive('/home/')).toBe(true);
    expect(isNewChatSidebarActive('/playground')).toBe(true);
    expect(isNewChatSidebarActive('/playground/abc')).toBe(true);
  });

  it('is inactive on other destinations', () => {
    expect(isNewChatSidebarActive('/home/dashboard')).toBe(false);
    expect(isNewChatSidebarActive('/marketplace')).toBe(false);
    expect(isNewChatSidebarActive('/home/projects')).toBe(false);
  });
});
