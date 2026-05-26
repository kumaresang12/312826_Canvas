import React, { useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

import { DashboardThumbnailCard } from './DashboardThumbnailCard';

export type DashboardThumbnailKind = 'ams' | 'worklist' | 'marketplace';
export type DashboardGroup = 'recent' | 'owned' | 'shared';
export type DashboardOpenEvent =
  | 'open-ams-dashboard'
  | 'open-worklist'
  | 'open-legacy-dashboard';

export type DashboardGalleryItem = {
  id: string;
  title: string;
  projectName: string;
  ownerName: string;
  updatedAt: string;
  route: string;
  openEvent: DashboardOpenEvent;
  group: DashboardGroup;
  thumbnailKind: DashboardThumbnailKind;
};

const DASHBOARD_GALLERY_ITEMS: DashboardGalleryItem[] = [
  {
    id: 'ams-dashboard',
    title: 'AMS Incident management',
    projectName: '',
    ownerName: '',
    updatedAt: '',
    route: '/home/ams-incidents',
    openEvent: 'open-ams-dashboard',
    group: 'recent',
    thumbnailKind: 'ams',
  },
  {
    id: 'worklist',
    title: 'Worklist',
    projectName: '',
    ownerName: '',
    updatedAt: '',
    route: '/home/worklist',
    openEvent: 'open-worklist',
    group: 'recent',
    thumbnailKind: 'worklist',
  },
  {
    id: 'user-dashboard',
    title: 'User Dashboard',
    projectName: '',
    ownerName: '',
    updatedAt: '',
    route: '/home/dashboard/marketplace',
    openEvent: 'open-legacy-dashboard',
    group: 'recent',
    thumbnailKind: 'marketplace',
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
  const location = useLocation();

  const visibleItems = useMemo(() => {
    return DASHBOARD_GALLERY_ITEMS.filter((item) => item.group === activeTab);
  }, [activeTab]);

  const handleOpenDashboardItem = (item: DashboardGalleryItem) => {
    if (isCanvasEmbedded) {
      const baseDetail = { tabId: `${item.id}-${Date.now()}` };
      window.dispatchEvent(
        new CustomEvent(item.openEvent, {
          detail: item.openEvent === 'open-ams-dashboard'
            ? { ...baseDetail, forceNew: true }
            : baseDetail,
        }),
      );
    } else {
      navigate(item.route);
    }
  };

  return (
    <section className="h-full min-h-0 overflow-auto px-5 py-5 md:px-6 md:py-6">
      <header className="mb-5">
        <h1 className="text-dashboard-display font-medium text-text-primary">
          All dashboards
        </h1>
        <div className="mt-spacing-xs flex flex-wrap items-center gap-1 text-body-sm text-text-secondary">
          <span>Collection of your preferred dashboards from across your tools.</span>
          <button type="button" className="text-brand-teal hover:underline">
            Show more
          </button>
        </div>
      </header>

      <div className="mb-5 flex items-center gap-spacing-xl border-b border-border-light">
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
