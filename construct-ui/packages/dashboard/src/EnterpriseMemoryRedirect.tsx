import React from 'react';
import { Navigate } from 'react-router-dom';

/** Deep-link / old gallery path → dashboard sibling tab path. */
export const EnterpriseMemoryRedirect: React.FC = () => (
  <Navigate to="/home/dashboard/enterprise-memory-admin" replace />
);
