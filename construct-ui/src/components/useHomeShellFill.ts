import { useEffect } from 'react';

const HOME_FILL_ATTR = 'data-riai-home-fill';

/** Exact `/home` only — not `/home/dashboard`. */
export function isHomeRoute(pathname: string): boolean {
  return pathname === '/home' || pathname === '/home/';
}

/**
 * Marks `<html>` on `/home` so `app-layout-home.css` can stretch shell `main`
 * for HomePage centering. Background size is owned by `.home-page-bg-art`
 * (viewport-capped) so height-fill does not rescale the ring after mount.
 *
 * TODO(remove): Drop this hook + `app-layout-home.css` + `useHomeShellFill.test.ts`
 * when `/home` is rebuilt from Framework cards or migrated into construct-ui
 * with shell-native page layout (no legacy HomePage height bridge).
 */
export function useHomeShellFill(pathname: string): void {
  useEffect(() => {
    const root = document.documentElement;
    if (isHomeRoute(pathname)) {
      root.setAttribute(HOME_FILL_ATTR, '');
    } else {
      root.removeAttribute(HOME_FILL_ATTR);
    }
    return () => {
      root.removeAttribute(HOME_FILL_ATTR);
    };
  }, [pathname]);
}
