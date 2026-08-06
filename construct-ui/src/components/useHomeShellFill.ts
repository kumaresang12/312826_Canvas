import { useEffect } from 'react';

const HOME_FILL_ATTR = 'data-riai-home-fill';

/** Exact `/home` only — not `/home/dashboard` (tabular). */
export function isHomeRoute(pathname: string): boolean {
  return pathname === '/home' || pathname === '/home/';
}

/**
 * Marks `<html>` while on `/home` so `app-layout-home.css` can:
 * - stretch shell `page` chrome (shell only full-height-fills `main` for tabular/card)
 * - hide HomePage's home-bg (shell Layout already paints bg-home-gradient)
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
