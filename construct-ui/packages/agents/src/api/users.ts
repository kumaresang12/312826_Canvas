/**
 * Tenant users — GET /v1/users (BFF cookie auth).
 * Used by Identity step Users picker for agent_users payloads.
 */

function getApiBaseUrl(): string {
  const cfg = (globalThis as { __CANVAS_CONFIG__?: Record<string, string> }).__CANVAS_CONFIG__ ?? {};
  const raw =
    cfg.VITE_CANVAS_API_URL ??
    cfg.VITE_API_BASE_URL ??
    (typeof import.meta !== 'undefined' ? import.meta.env?.VITE_CANVAS_API_URL : undefined) ??
    (typeof import.meta !== 'undefined' ? import.meta.env?.VITE_API_BASE_URL : undefined) ??
    '';
  return String(raw).replace(/\/$/, '');
}

/** User row from GET /v1/users (backend UserResponse). */
export type TenantUser = {
  user_id: string;
  tenant_id: string;
  name?: string | null;
  email?: string | null;
  preferred_username?: string | null;
  given_name?: string | null;
  family_name?: string | null;
  roles?: string[];
  email_verified?: boolean;
  region?: string | null;
  created_at?: string;
  updated_at?: string;
};

/** Display label for Identity Users field / agent_users.name. */
export function tenantUserDisplayName(user: TenantUser): string {
  const fromParts = [user.given_name, user.family_name]
    .map((part) => (typeof part === 'string' ? part.trim() : ''))
    .filter(Boolean)
    .join(' ');
  if (fromParts) return fromParts;
  if (typeof user.name === 'string' && user.name.trim()) return user.name.trim();
  if (typeof user.preferred_username === 'string' && user.preferred_username.trim()) {
    return user.preferred_username.trim();
  }
  if (typeof user.email === 'string' && user.email.trim()) return user.email.trim();
  return user.user_id;
}

/** First letter for avatar circle (matches Users picker design). */
export function tenantUserInitial(user: TenantUser): string {
  const name = tenantUserDisplayName(user);
  const letter = name.trim().charAt(0);
  return letter ? letter.toUpperCase() : '?';
}

/** Soft avatar tones — token-first with identical visual fallbacks. */
const AVATAR_PALETTE = [
  {
    bg: 'var(--color-bg-brand-primary, rgba(70, 175, 184, 0.18))',
    fg: 'var(--color-text-secondary, #344054)',
  },
  {
    bg: 'var(--color-bg-avatar-2, rgba(158, 119, 237, 0.18))',
    fg: 'var(--color-text-secondary, #344054)',
  },
  {
    bg: 'var(--color-bg-avatar-3, rgba(212, 175, 120, 0.28))',
    fg: 'var(--color-text-secondary, #344054)',
  },
  {
    bg: 'var(--color-bg-avatar-4, rgba(246, 147, 178, 0.22))',
    fg: 'var(--color-text-secondary, #344054)',
  },
  {
    bg: 'var(--color-bg-avatar-5, rgba(83, 177, 253, 0.2))',
    fg: 'var(--color-text-secondary, #344054)',
  },
] as const;

/** Stable soft avatar colors from user id. */
export function tenantUserAvatarTone(userId: string): { bg: string; fg: string } {
  let hash = 0;
  for (let i = 0; i < userId.length; i += 1) {
    hash = (hash + userId.charCodeAt(i) * (i + 1)) % 997;
  }
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
}

/**
 * Fetch all users for the authenticated tenant.
 * GET /v1/users
 */
export async function fetchTenantUsers(): Promise<TenantUser[]> {
  const response = await fetch(`${getApiBaseUrl()}/v1/users`, {
    method: 'GET',
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      'Accept-Language': 'en',
    },
  });

  if (!response.ok) {
    let errorMessage = `GET /v1/users failed: ${response.status}`;
    try {
      const errorData = (await response.json()) as { detail?: string; message?: string };
      errorMessage = errorData.detail || errorData.message || errorMessage;
    } catch {
      errorMessage = response.statusText || errorMessage;
    }
    throw new Error(errorMessage);
  }

  const data: unknown = await response.json();
  if (!Array.isArray(data)) return [];
  return data.filter(
    (row): row is TenantUser =>
      Boolean(row) &&
      typeof row === 'object' &&
      typeof (row as TenantUser).user_id === 'string' &&
      (row as TenantUser).user_id.trim().length > 0,
  );
}
