import React from 'react';
import { EnterpriseMemoryAdminPage } from '@/micro-frontends/MicroFrontendHost';
import { LegacyProviders } from './LegacyProviders';

/**
 * Enterprise Memory Admin as a dashboard workspace sibling tab
 * (same pattern as AMS / Worklist / User Dashboard).
 */
export const EnterpriseMemoryPage: React.FC = () => (
  <LegacyProviders>
    <EnterpriseMemoryAdminPage />
  </LegacyProviders>
);
