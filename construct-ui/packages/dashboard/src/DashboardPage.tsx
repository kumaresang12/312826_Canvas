import React from 'react';
import { DashboardGallery } from '@/components/dashboard/DashboardGallery';
import { LegacyProviders } from './LegacyProviders';

export const DashboardPage: React.FC = () => (
  <LegacyProviders>
    <DashboardGallery />
  </LegacyProviders>
);
