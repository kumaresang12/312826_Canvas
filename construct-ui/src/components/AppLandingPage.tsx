import React, { useEffect } from 'react';
import { CanvasLandingPage } from '@riai/canvas-shell';

import { clearPlaygroundTabsIfSessionExpired } from '@/auth/redirectToLoginDueToAuthFailure';

/**
 * RIAI landing / splash page.
 *
 * Renders the full-screen login splash with RIAI branding.
 * Auth state and branding are wired by CanvasLandingPage via the shell
 * contexts — no props required here.
 *
 * Registered as a Canvas plugin at `/` with bypassLayout: true so the
 * full splash renders without the shell chrome (sidebar / header).
 */
export const AppLandingPage: React.FC = () => {
  useEffect(() => {
    clearPlaygroundTabsIfSessionExpired();
  }, []);

  return (
    <CanvasLandingPage
      heroTitle="Reinvention"
      heroSubtitle="Reinvent Smarter with AI"
      heroBadgeText="AI-DRIVEN"
      cardTitle="Get Started with AI"
      loginButtonText="Login with SSO"
      supportHref="mailto:riai.demo.support@accenture.com?subject=Reinvention.ai%20support"
      copyrightText="© 2026 Accenture. All rights reserved."
      redirectTo="/home"
    />
  );
};
