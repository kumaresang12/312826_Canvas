import React from 'react';
import { AmsIncidentDashboard } from '@/components/dashboard/AmsIncidentDashboard';
import { LegacyProviders } from './LegacyProviders';

export const AmsPage: React.FC = () => (
  <LegacyProviders>
    <AmsIncidentDashboard />
  </LegacyProviders>
);
