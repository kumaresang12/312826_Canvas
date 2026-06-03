import { beforeEach, describe, expect, it, vi } from 'vitest';

import { SSO_REDIRECT_GUARD_KEY, triggerSsoReauth } from './BffAuthAPI';

let assignMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  sessionStorage.clear();
  assignMock = vi.fn();
  // jsdom's window.location.assign is a noop that warns; replace the whole
  // object so we can both observe assign() and control pathname/search/hash.
  Object.defineProperty(window, 'location', {
    configurable: true,
    writable: true,
    value: {
      origin: 'http://localhost',
      pathname: '/home/projects/p1/brief/b1',
      search: '?prompt=hello',
      hash: '',
      assign: assignMock,
    },
  });
});

describe('triggerSsoReauth (single-flight guard)', () => {
  it('redirects once and sets the guard', () => {
    expect(triggerSsoReauth()).toBe(true);
    expect(assignMock).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem(SSO_REDIRECT_GUARD_KEY)).toBe('1');
  });

  it('is a no-op while a redirect is already in flight', () => {
    expect(triggerSsoReauth()).toBe(true);
    expect(triggerSsoReauth()).toBe(false);
    expect(triggerSsoReauth()).toBe(false);
    expect(assignMock).toHaveBeenCalledTimes(1);
  });

  it('captures the current location as return_to', () => {
    triggerSsoReauth();
    const target = assignMock.mock.calls[0][0] as string;
    expect(target).toContain(
      `return_to=${encodeURIComponent('/home/projects/p1/brief/b1?prompt=hello')}`,
    );
  });

  it('honours an explicit return_to override', () => {
    triggerSsoReauth('/custom/path');
    const target = assignMock.mock.calls[0][0] as string;
    expect(target).toContain(`return_to=${encodeURIComponent('/custom/path')}`);
  });
});
