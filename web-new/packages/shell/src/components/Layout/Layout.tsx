import React from 'react';
import { Outlet } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Header } from './Header';

/**
 * Shell chrome wrapper used as a React Router layout route element.
 * Renders the sidebar, header, and an <Outlet /> where the matched child
 * route's page component renders.
 *
 * Routes with bypassLayout: true in their RouteDefinition are rendered
 * outside this component (at the Routes root level in routes.tsx), so they
 * get a full-screen canvas with no sidebar or header.
 */
export const Layout: React.FC = () => (
  <div style={{ display: 'flex', height: '100vh', overflow: 'hidden' }}>
    <Sidebar />
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <Header />
      <main
        style={{
          flex: 1,
          overflow: 'auto',
          padding: 24,
          background: 'var(--riai-surface)',
        }}
      >
        <Outlet />
      </main>
    </div>
  </div>
);
