import React from 'react';
import { useLocation } from 'react-router-dom';
import { NotFoundPage } from '@canvas/ui';

/**
 * Router-aware 404 page. Reads the current pathname from react-router and
 * delegates to the @canvas/ui NotFoundPage (dumb, overrideable via
 * componentOverrideRegistry('NotFoundPage')).
 *
 * Lives in @canvas/shell (not @canvas/ui) because it needs react-router-dom.
 */
export const NotFound: React.FC = () => {
  const { pathname } = useLocation();
  return <NotFoundPage pathname={pathname} />;
};
