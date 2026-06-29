import React from 'react';
import { SidebarSection } from '@riai/canvas-ui';
import { useFederatedSidebar } from '../../../sidebar';
import { useSidebarContext } from '../../../sidebar/SidebarDataContext';
import { SidebarNavItem } from '../SidebarNavItem';

export const FederatedRemotesSection: React.FC = () => {
  const items = useFederatedSidebar();
  const { config } = useSidebarContext();
  const label = config?.federatedSectionLabel ?? 'Connected Apps';

  if (items.length === 0) return null;

  return (
    <SidebarSection title={label} defaultOpen>
      {items.map((item) => (
        <SidebarNavItem key={item.path} to={item.path} label={item.label} icon={item.icon} />
      ))}
    </SidebarSection>
  );
};
