import React from 'react';
import Worklist from '@/components/WorklistView';
import { LegacyProviders } from './LegacyProviders';

export const WorklistPage: React.FC = () => (
  <LegacyProviders>
    <Worklist />
  </LegacyProviders>
);
