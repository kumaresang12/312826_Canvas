/**
 * Replaces removed web/src/auth/hooks/useAuth for the AMS MF remote build.
 * Cookie session via /v1/auth/me (same model as EM). See AmsDashboard-Federation-Migration-Spec.md §2.
 */
import { useCallback, useEffect, useState } from 'react';

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated' | 'error';

export interface User {
  id: string;
  email: string;
  name: string;
  roles?: string[];
  tenant?: string;
}

interface AuthMeWireUser {
  id?: string;
  sub?: string;
  email?: string;
  name?: string;
  preferred_username?: string;
  roles?: string[];
  groups?: string[];
  tenant?: string;
}

interface AuthMeResponse {
  authenticated?: boolean;
  user?: AuthMeWireUser | null;
}

function parseAuthMe(data: AuthMeResponse & AuthMeWireUser): User | null {
  const wire: AuthMeWireUser | null =
    data.user ?? (data.authenticated === undefined ? (data as AuthMeWireUser) : null);
  if (data.authenticated === false || !wire?.email) return null;

  const id = (wire.id ?? wire.sub ?? wire.email).trim();
  const roles = Array.isArray(wire.roles) ? wire.roles : [];
  const groups = Array.isArray(wire.groups) && wire.groups.length > 0 ? wire.groups : roles;

  return {
    id,
    email: wire.email,
    name: wire.name ?? wire.preferred_username ?? wire.email,
    roles: groups,
    tenant: wire.tenant,
  };
}

type AuthMeResult = { user: User | null; status: AuthStatus };

let authMeCache: AuthMeResult | null = null;
let authMeInFlight: Promise<AuthMeResult> | null = null;

async function loadAuthMe(signal?: AbortSignal): Promise<AuthMeResult> {
  if (authMeCache) {
    return authMeCache;
  }
  if (authMeInFlight) {
    return authMeInFlight;
  }

  authMeInFlight = (async () => {
    try {
      const res = await fetch('/v1/auth/me', {
        method: 'GET',
        credentials: 'include',
        signal,
      });
      if (!res.ok) {
        return { user: null, status: 'unauthenticated' as const };
      }
      const data = (await res.json()) as AuthMeResponse & AuthMeWireUser;
      const parsed = parseAuthMe(data);
      return {
        user: parsed,
        status: parsed ? ('authenticated' as const) : ('unauthenticated' as const),
      };
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw err;
      }
      return { user: null, status: 'unauthenticated' as const };
    }
  })();

  try {
    const result = await authMeInFlight;
    authMeCache = result;
    return result;
  } finally {
    authMeInFlight = null;
  }
}

export function useAuth() {
  const [status, setStatus] = useState<AuthStatus>(() => authMeCache?.status ?? 'loading');
  const [user, setUser] = useState<User | null>(() => authMeCache?.user ?? null);

  useEffect(() => {
    if (authMeCache) {
      setUser(authMeCache.user);
      setStatus(authMeCache.status);
      return;
    }

    const controller = new AbortController();
    void (async () => {
      try {
        const result = await loadAuthMe(controller.signal);
        setUser(result.user);
        setStatus(result.status);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setUser(null);
        setStatus('unauthenticated');
      }
    })();
    return () => controller.abort();
  }, []);

  const login = useCallback(() => {
    const returnTo = encodeURIComponent(window.location.pathname + window.location.search);
    window.location.assign(`/login?returnTo=${returnTo}`);
  }, []);

  const logout = useCallback(() => {
    window.location.assign('/logout');
  }, []);

  return {
    status,
    user,
    error: null,
    login,
    logout,
    refreshSession: async () => {},
    isAuthenticated: status === 'authenticated',
    userInfo: user,
  };
}
