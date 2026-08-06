import { describe, it, expect } from 'vitest';
import { isNewChatSidebarActive } from './isNewChatSidebarActive';

describe('isNewChatSidebarActive', () => {
  it('is active on home (post-login landing)', () => {
    expect(isNewChatSidebarActive('/home')).toBe(true);
    expect(isNewChatSidebarActive('/home/')).toBe(true);
  });

  it('is active on playground (draft and existing chats)', () => {
    expect(isNewChatSidebarActive('/playground')).toBe(true);
    expect(isNewChatSidebarActive('/playground/abc-123')).toBe(true);
  });

  it('is not active on other primary nav destinations', () => {
    expect(isNewChatSidebarActive('/home/dashboard')).toBe(false);
    expect(isNewChatSidebarActive('/marketplace')).toBe(false);
    expect(isNewChatSidebarActive('/home/projects')).toBe(false);
    expect(isNewChatSidebarActive('/home/agents')).toBe(false);
    expect(isNewChatSidebarActive('/home/favorites')).toBe(false);
  });
});
