import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { getBooleanConfig } from '../../config/runtime';

import { DashboardThumbnailCard } from './DashboardThumbnailCard';

export type DashboardThumbnailKind =
  | 'ams'
  | 'worklist'
  | 'marketplace'
  | 'enterprise-memory-admin'
  | 'talent-acquisition';

export type DashboardGroup = 'recent' | 'owned' | 'shared';

export type DashboardOpenEvent =
  | 'open-ams-dashboard'
  | 'open-worklist'
  | 'open-legacy-dashboard'
  | 'open-enterprise-memory-admin'
  | 'open-talent-acquisition'
  | 'open-controlplane-superadmin';

export type DashboardGalleryItem = {
  id: string;
  title: string;
  route: string;
  openEvent: DashboardOpenEvent;
  group: DashboardGroup;
  thumbnailKind: DashboardThumbnailKind;
  projectLabel?: string;
  ownerName?: string;
  ownerInitials?: string;
  updatedAtLabel?: string;
};

const STATIC_GALLERY_ITEMS: DashboardGalleryItem[] = [
  {
    id: 'ams-dashboard',
    title: 'AMS Incident management',
    route: '/home/ams-incidents',
    openEvent: 'open-ams-dashboard',
    group: 'recent',
    thumbnailKind: 'ams',
  },
  {
    id: 'worklist',
    title: 'Worklist',
    route: '/home/worklist',
    openEvent: 'open-worklist',
    group: 'recent',
    thumbnailKind: 'worklist',
  },
  {
    id: 'user-dashboard',
    title: 'User Dashboard',
    route: '/playground',
    openEvent: 'open-legacy-dashboard',
    group: 'recent',
    thumbnailKind: 'marketplace',
  },
  {
    id: 'enterprise-memory-admin',
    title: 'Enterprise Memory Admin',
    route: '/home/enterprise-memory-admin',
    openEvent: 'open-enterprise-memory-admin',
    group: 'recent',
    thumbnailKind: 'enterprise-memory-admin',
  },
  {
    id: 'talent-acquisition',
    title: 'Talent Acquisition',
    route: '/home/talent-acquisition',
    openEvent: 'open-talent-acquisition',
    group: 'recent',
    thumbnailKind: 'talent-acquisition',
  },
];

const DASHBOARD_FILTER_TABS: Array<{ id: DashboardGroup; label: string }> = [
  { id: 'recent', label: 'Recent' },
  { id: 'owned', label: 'Owned by me' },
  { id: 'shared', label: 'Shared with me' },
];

type DashboardGalleryProps = {
  isCanvasEmbedded?: boolean;
};

export function DashboardGallery({ isCanvasEmbedded = false }: DashboardGalleryProps) {
  const [activeTab, setActiveTab] = useState<DashboardGroup>('recent');
  const navigate = useNavigate();

  const showAmsDashboardTile = getBooleanConfig('VITE_CANVAS_AMS_DASHBOARD');
  const showEnterpriseMemoryDashboardTile = true;

  const dashboardItems = useMemo(() => {
    return STATIC_GALLERY_ITEMS.filter((item: DashboardGalleryItem) => {
      if (item.id === 'ams-dashboard') {
        return showAmsDashboardTile;
      }
      if (item.id === 'enterprise-memory-admin') {
        return showEnterpriseMemoryDashboardTile;
      }
      return true;
    });
  }, [showAmsDashboardTile, showEnterpriseMemoryDashboardTile]);

  const visibleItems = useMemo(() => {
    return dashboardItems.filter((item) => item.group === activeTab);
  }, [activeTab, dashboardItems]);

  const handleOpenDashboardItem = (item: DashboardGalleryItem) => {
    if (isCanvasEmbedded) {
      const baseDetail = { tabId: `${item.id}-${Date.now()}` };
      window.dispatchEvent(
        new CustomEvent(item.openEvent, {
          detail: baseDetail,
        }),
      );
    } else {
      navigate(item.route);
    }
  };

  return (
    <section className="h-full min-h-0 overflow-auto px-5 py-5 md:px-6 md:py-6">
      <header className="mb-6">
        <h1 className="text-dashboard-display font-medium tracking-tight text-text-primary">
          All dashboards
        </h1>
        <div className="mt-spacing-xs flex flex-wrap items-center gap-2 text-body-sm text-text-secondary">
          <span>Collection of your preferred dashboards from across your tools.</span>
          <span className="text-brand-teal">
            Show more
          </span>
        </div>
      </header>

      <div className="mb-6 flex items-center gap-spacing-xl border-b border-border-light">
        {DASHBOARD_FILTER_TABS.map((tab) => {
          const isActive = tab.id === activeTab;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`relative -mb-px border-b-2 px-0 pb-spacing-sm pt-spacing-xs text-body-sm font-medium transition-colors ${
                isActive
                  ? 'border-brand-teal text-text-primary'
                  : 'border-transparent text-text-secondary hover:text-text-primary'
              }`}
              aria-pressed={isActive}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {visibleItems.length === 0 ? (
        <div className="rounded-xl border border-border-light bg-bg-white p-6 text-[14px] text-text-secondary">
          No dashboards found in this section.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visibleItems.map((item) => (
            <DashboardThumbnailCard
              key={item.id}
              item={item}
              onOpen={handleOpenDashboardItem}
            />
          ))}
        </div>
      )}
    </section>
  );
}
