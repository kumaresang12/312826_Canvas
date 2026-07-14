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
        // Use id as key — path is not guaranteed unique if two remotes share a base href
        <SidebarNavItem key={item.id ?? item.path} to={item.path} label={item.label} icon={item.icon} />
      ))}
    </SidebarSection>
  );
};
