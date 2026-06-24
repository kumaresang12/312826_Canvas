import React, { useEffect } from 'react';

import { registerRaiTheme } from '../components/control-plane/echartsTheme';
import ControlPlaneShell from '../components/control-plane/ControlPlaneShell';

export default function ControlPlanePage() {
  useEffect(() => {
    registerRaiTheme();
  }, []);

  return <ControlPlaneShell />;
}
