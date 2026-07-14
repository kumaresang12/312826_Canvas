import React, { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { LandingPage, HeaderBar } from '@riai/canvas-ui';
import type { LandingPageProps } from '@riai/canvas-ui';
import { usePlugins } from '@riai/canvas-contracts';
import { useBranding } from '../../branding/BrandingContext';
import { useAuth } from '../../hooks/useAuth';
import { HeaderBrand } from '../Layout/HeaderBrand';

function firstPluginPath(loginPath: string, plugins: ReturnType<typeof usePlugins>): string {
  for (const p of plugins) {
    if (!p.isLoaded || !p.module?.routeManifest) continue;
    const base = (p.module.routeManifest.basePath ?? '').replace(/^\/+|\/+$/g, '');
    for (const r of p.module.routeManifest.routes) {
      const path = '/' + (base ? `${base}/${r.path.replace(/^\/+/, '')}` : r.path.replace(/^\/+/, ''));
      if (path !== loginPath && path !== '/*') return path;
    }
  }
  return loginPath;
}

const SESSION_EXPIRED_KEY = 'canvas_session_expired';

export interface CanvasLandingPageProps {
  /**
   * Where to send authenticated users.
   * Defaults to the first non-login plugin route (respecting basePath prefixes),
   * so plugins that declare basePath='/ump' automatically redirect to '/ump/home'
   * without the host needing to hardcode it.
   */
  redirectTo?: string;

  // Allow callers to override/extend any LandingPage prop except
  // onLogin and isLoading — those are driven by auth state here.
  logo?: React.ReactNode;
  heroTitle?: React.ReactNode;
  heroSubtitle?: string;
  heroBadgeText?: string;
  cardTitle?: string;
  loginButtonText?: string;
  supportHref?: string;
  copyrightText?: string;
}

/**
 * Smart landing page wrapper for @riai/canvas-shell apps.
 *
 * Wires branding (useBranding), auth (useAuth), and session-expired state
 * to the dumb @riai/canvas-ui LandingPage component. Host apps that need a custom
 * design should use LandingPage directly instead.
 *
 * Usage:
 *   <CanvasLandingPage
 *     heroTitle="My App"
 *     redirectTo="/dashboard"
 *   />
 */
export const CanvasLandingPage: React.FC<CanvasLandingPageProps> = ({
  redirectTo,
  logo,
  heroTitle,
  heroSubtitle,
  heroBadgeText,
  cardTitle,
  loginButtonText,
  supportHref,
  copyrightText,
}) => {
  const branding = useBranding();
  const { isAuthenticated, state, login } = useAuth();
  const plugins = usePlugins();
  // Fall back to auto-detecting the first non-login plugin path (including basePath
  // prefix) when the caller doesn't specify redirectTo explicitly. This means a
  // plugin declaring basePath='/ump' will auto-redirect to '/ump/home' without the
  // host needing a hardcoded path.
  const effectiveRedirectTo = redirectTo ?? firstPluginPath('/', plugins);

  const [sessionExpired, setSessionExpired] = useState(false);

  // Read the session-expired flag from sessionStorage on mount.
  // The flag is written by the auth system when a session times out.
  useEffect(() => {
    if (sessionStorage.getItem(SESSION_EXPIRED_KEY) === '1') {
      setSessionExpired(true);
    }
  }, []);

  const handleDismissSessionExpired = () => {
    setSessionExpired(false);
    sessionStorage.removeItem(SESSION_EXPIRED_KEY);
  };

  const handleLogin = () => {
    // Clear the expired flag before initiating a new login flow
    sessionStorage.removeItem(SESSION_EXPIRED_KEY);
    login?.();
  };

  // Redirect authenticated users away from the landing page
  if (isAuthenticated) {
    return <Navigate to={effectiveRedirectTo} replace />;
  }

  const appName = branding.appName ?? 'Canvas';

  // Collect only defined overrides so the dumb component's defaults kick in
  // for anything not explicitly provided.
  const overrides: Partial<LandingPageProps> = {};
  if (logo !== undefined) overrides.logo = logo;
  if (heroTitle !== undefined) overrides.heroTitle = heroTitle;
  if (heroSubtitle !== undefined) overrides.heroSubtitle = heroSubtitle;
  if (heroBadgeText !== undefined) overrides.heroBadgeText = heroBadgeText;
  if (cardTitle !== undefined) overrides.cardTitle = cardTitle;
  if (loginButtonText !== undefined) overrides.loginButtonText = loginButtonText;
  if (supportHref !== undefined) overrides.supportHref = supportHref;
  if (copyrightText !== undefined) overrides.copyrightText = copyrightText;

  return (
    <LandingPage
      appName={appName}
      header={<HeaderBar left={<HeaderBrand />} />}
      onLogin={handleLogin}
      isLoading={state === 'loading'}
      sessionExpired={sessionExpired}
      onDismissSessionExpired={handleDismissSessionExpired}
      {...overrides}
    />
  );
};
