import React from 'react';
import { useLocation } from 'react-router-dom';
import { NotFoundPage } from '@riai/canvas-ui';

/**
 * Router-aware 404 page. Reads the current pathname from react-router and
 * delegates to the @riai/canvas-ui NotFoundPage (dumb, overrideable via
 * componentOverrideRegistry('NotFoundPage')).
 *
 * Lives in @riai/canvas-shell (not @riai/canvas-ui) because it needs react-router-dom.
 */
export const NotFound: React.FC = () => {
  const { pathname } = useLocation();
  return <NotFoundPage pathname={pathname} />;
};
