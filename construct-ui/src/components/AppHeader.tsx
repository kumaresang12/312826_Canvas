import React from 'react';
import { Header } from '@riai/canvas-shell';

/**
 * RIAI product header. Thin wrapper around the framework's Header so
 * construct-ui can customise it later (extra actions, different brand,
 * user avatar wired to RIAI APIs) without changing AppLayout.
 */
export const AppHeader: React.FC = () => <Header />;
