import React from 'react';
import { MarketplaceDashboard } from '@/components/dashboard/MarketplaceDashboard';
import { LegacyProviders } from './LegacyProviders';

export const UserDashboardPage: React.FC = () => (
  <LegacyProviders>
    <MarketplaceDashboard />
  </LegacyProviders>
);
