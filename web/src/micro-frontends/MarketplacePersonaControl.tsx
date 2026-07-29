import React, { useMemo, useState, useCallback, useEffect } from 'react';
// Use web auth shim (construct-ui maps shell groups → roles). Do NOT import
// @riai/canvas-contracts from web/ — Docker/Vite cannot resolve it from this package.
import { useAuth } from '../auth/hooks/useAuth';

export type MarketplacePersona = 'employee' | 'consumer' | 'orgadmin' | 'engineering';

export const PERSONA_STORAGE_KEY = 'canvas.marketplace.persona';
export const MARKETPLACE_ROLES_EVENT = 'marketplace-roles';

const PERSONA_OPTIONS: Array<{
  id: MarketplacePersona;
  label: string;
  route: string;
}> = [
  { id: 'employee', label: 'Employee', route: '/ppl-reinv' },
  { id: 'consumer', label: 'Consumer', route: '/ppl-reinv-consumer' },
  { id: 'engineering', label: 'Engineering', route: '/ppl-reinv-engineering' },
  { id: 'orgadmin', label: 'Org Admin', route: '/ppl-reinv-orgadmin' },
];

function normalizeRoles(roles: unknown): string[] {
  if (!Array.isArray(roles)) return [];
  const seen = new Set<string>();
  for (const role of roles) {
    const value = String(role ?? '')
      .trim()
      .replace(/^\//, '')
      .toLowerCase();
    if (value) seen.add(value);
  }
  return Array.from(seen);
}

function emitPersonaChange(persona: MarketplacePersona, route: string) {
  window.dispatchEvent(
    new CustomEvent('marketplace-persona-change', {
      detail: { persona, route },
    }),
  );
}

/**
 * Shown in Canvas topbar while Marketplace MF is open.
 * Displays token/shell roles and lets the user switch Marketplace persona; mkp-ui
 * listens for `marketplace-persona-change` and updates its sidebar tabs/routes.
 */
export function MarketplacePersonaControl() {
  // Under construct-ui, the auth shim maps shell groups → roles on user.roles.
  const auth = useAuth() as {
    user?: {
      roles?: string[];
      groups?: string[];
    } | null;
  };
  const user = auth.user;
  const shellRoles = useMemo(
    () => normalizeRoles([...(user?.roles ?? []), ...(user?.groups ?? [])]),
    [user?.roles, user?.groups],
  );

  // mkp-ui may enrich with marketplace client roles after it mounts.
  const [remoteRoles, setRemoteRoles] = useState<string[]>([]);
  useEffect(() => {
    const onRoles = (event: Event) => {
      const detail = (event as CustomEvent<{ roles?: unknown }>).detail;
      setRemoteRoles(normalizeRoles(detail?.roles));
    };
    window.addEventListener(MARKETPLACE_ROLES_EVENT, onRoles);
    return () => window.removeEventListener(MARKETPLACE_ROLES_EVENT, onRoles);
  }, []);

  // Also read roles from mkp-api session token (same-origin on cluster).
  useEffect(() => {
    let cancelled = false;
    const base =
      (import.meta.env.VITE_MKP_API_URL as string | undefined)?.trim() ||
      `${window.location.origin}/riai/marketplace-api`;
    (async () => {
      try {
        const res = await fetch(`${base.replace(/\/+$/, '')}/auth/me`, {
          credentials: 'include',
        });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as { roles?: unknown; groups?: unknown };
        const next = normalizeRoles([...(data.roles as unknown[] ?? []), ...(data.groups as unknown[] ?? [])]);
        if (next.length) setRemoteRoles(next);
      } catch {
        /* remote event / shell roles remain */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const roles = useMemo(() => {
    const merged = normalizeRoles([...shellRoles, ...remoteRoles]);
    return merged;
  }, [shellRoles, remoteRoles]);

  const hasAdmin = roles.includes('admin');
  const hasContributor = roles.includes('contributor');
  const hasReviewer = roles.includes('reviewer');
  const hasUser = roles.includes('user');

  // Same filter rules as mkp-ui PPLReInventedSidebar personaOptions.
  const availablePersonas = useMemo(() => {
    return PERSONA_OPTIONS.filter((option) => {
      if (hasAdmin) return option.id !== 'engineering' || hasContributor || hasReviewer;
      if (hasContributor || hasReviewer) return option.id === 'employee' || option.id === 'engineering';
      if (hasUser) return option.id === 'employee';
      return option.id === 'employee';
    });
  }, [hasAdmin, hasContributor, hasReviewer, hasUser]);

  const defaultPersona = useMemo((): MarketplacePersona => {
    if (availablePersonas.some((p) => p.id === 'engineering') && (hasContributor || hasReviewer)) {
      return 'engineering';
    }
    if (availablePersonas.some((p) => p.id === 'orgadmin') && hasAdmin) return 'orgadmin';
    return availablePersonas[0]?.id ?? 'employee';
  }, [availablePersonas, hasAdmin, hasContributor, hasReviewer]);

  const [persona, setPersona] = useState<MarketplacePersona>(() => {
    try {
      const stored = localStorage.getItem(PERSONA_STORAGE_KEY) as MarketplacePersona | null;
      if (stored && PERSONA_OPTIONS.some((p) => p.id === stored)) return stored;
    } catch {
      /* ignore */
    }
    return 'employee';
  });
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!availablePersonas.some((p) => p.id === persona)) {
      setPersona(defaultPersona);
    }
  }, [availablePersonas, defaultPersona, persona]);

  useEffect(() => {
    const option = PERSONA_OPTIONS.find((p) => p.id === persona);
    if (!option) return;
    try {
      localStorage.setItem(PERSONA_STORAGE_KEY, persona);
    } catch {
      /* ignore */
    }
    emitPersonaChange(persona, option.route);
  }, [persona]);

  const onSelect = useCallback((next: MarketplacePersona) => {
    setPersona(next);
    setOpen(false);
  }, []);

  const roleLabel = roles.length > 0 ? roles.join(', ') : 'no marketplace roles';
  const personaLabel = PERSONA_OPTIONS.find((p) => p.id === persona)?.label ?? persona;

  return (
    <div className="relative flex max-w-[min(480px,50vw)] items-center gap-2 pr-3 text-[12px] text-text-secondary">
      <span className="min-w-0 truncate" title={`Token roles: ${roleLabel}`}>
        Roles: <span className="font-medium text-text-primary">{roleLabel}</span>
      </span>
      <div className="relative shrink-0">
        <button
          type="button"
          className="flex items-center gap-1.5 rounded-md border border-border-light bg-bg-white px-2.5 py-1 text-[12px] font-medium text-text-primary hover:bg-bg-muted"
          aria-haspopup="listbox"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          title={`Switch Marketplace persona — roles: ${roleLabel}`}
        >
          Persona: {personaLabel}
          <span aria-hidden className="text-[10px] opacity-70">
            ▾
          </span>
        </button>
        {open && (
          <ul
            role="listbox"
            className="absolute right-0 z-50 mt-1 min-w-[180px] rounded-md border border-border-light bg-bg-white py-1 shadow-md"
          >
            {availablePersonas.map((option) => (
              <li key={option.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={persona === option.id}
                  className={`flex w-full px-3 py-1.5 text-left text-[13px] hover:bg-bg-muted ${
                    persona === option.id ? 'font-semibold text-text-primary' : 'text-text-secondary'
                  }`}
                  onClick={() => onSelect(option.id)}
                >
                  {option.label}
                </button>
              </li>
            ))}
            {availablePersonas.length === 0 && (
              <li className="px-3 py-2 text-[12px] text-text-disabled">No personas for current roles</li>
            )}
          </ul>
        )}
      </div>
    </div>
  );
}
