import type { User } from '../auth/types';

/**
 * Returns the uppercased initials for a display name: the first and last
 * initials, or the first two letters of a single-word name. A blank or empty
 * name yields an empty string so callers can fall back to a neutral placeholder.
 */
export const getInitials = (name: string): string => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '';
  const first = parts[0]?.[0] ?? '';
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : (parts[0]?.[1] ?? '');
  return `${first}${last}`.toUpperCase();
};

/**
 * Resolves the initials to render in a user avatar for the logged-in user.
 * Prefers the display name, then falls back to the first character of the
 * email. Returns an empty string when neither is available so the caller can
 * show a neutral placeholder rather than a fabricated identity.
 */
export const getUserInitials = (user?: Pick<User, 'name' | 'email'> | null): string => {
  const fromName = getInitials(user?.name ?? '');
  if (fromName) return fromName;
  return user?.email?.[0]?.toUpperCase() ?? '';
};
