import React from 'react';
import { Layout } from '@riai/canvas-shell';
import { AppSidebar } from './AppSidebar';
import { WorkspaceTenantSelector } from './WorkspaceTenantSelector';

/**
 * construct-ui's layout — the shell's chrome with the riai-specific AppSidebar.
 * Pass this to <AppRoutes layout={AppLayout} /> so plugin pages render inside
 * the correct chrome.
 *
 * Includes the WorkspaceTenantSelector in the header for tenant/workspace switching.
 */
export const AppLayout: React.FC = () => (
  <div className="relative">
    <Layout sidebar={AppSidebar} />
    {/* Workspace/Tenant selector positioned in header */}
    <div className="fixed top-3 right-20 z-40 pointer-events-auto">
      <WorkspaceTenantSelector />
    </div>
  </div>
);
