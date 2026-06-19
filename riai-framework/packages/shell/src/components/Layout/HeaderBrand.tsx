import React from 'react';
import { Link } from 'react-router-dom';
import { LogoImage, useTheme } from '@riai/canvas-ui';
import { ROUTE_PATHS } from '../../router/paths';
import { useBranding } from '../../branding/BrandingContext';

/**
 * Header brand region — the theme-aware logo linking to HOME. Reads the logo
 * from shell branding (ShellBranding.logo / renderBrand), defaulting to the
 * RIAI logo. Owns its router + theme wiring; drop into the HeaderBar `left`
 * slot. Swap this out independently to change the brand area.
 */
export const HeaderBrand: React.FC = () => {
  const { mode } = useTheme();
  const { logo, renderBrand, appName } = useBranding();

  const brand = renderBrand ? (
    renderBrand({ mode })
  ) : (
    <LogoImage
      mode={mode}
      lightSrc={logo?.lightSrc}
      darkSrc={logo?.darkSrc}
      height={logo?.height}
      alt={logo?.alt ?? appName}
    />
  );

  return (
    <Link
      to={ROUTE_PATHS.HOME}
      style={{ display: 'flex', alignItems: 'center' }}
      aria-label="Home"
    >
      {brand}
    </Link>
  );
};
