import React from 'react';
import { Layout } from '@riai/canvas-shell';
import { AppSidebar } from './AppSidebar';

/**
 * construct-ui's layout — the shell's chrome with the riai-specific AppSidebar.
 * Pass this to <AppRoutes layout={AppLayout} /> so plugin pages render inside
 * the correct chrome.
 */
export const AppLayout: React.FC = () => <Layout sidebar={AppSidebar} />;
