import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

import { getBooleanConfig } from '../../config/runtime';
import { getMicroFrontendGalleryItems } from '../../micro-frontends/registry';

import { DashboardThumbnailCard } from './DashboardThumbnailCard';

export type DashboardThumbnailKind =
  | 'ams'
  | 'worklist'
  | 'marketplace'
  | 'enterprise-memory-admin';

export type DashboardGroup = 'recent' | 'owned' | 'shared';

export type DashboardOpenEvent =
  | 'open-ams-dashboard'
  | 'open-worklist'
  | 'open-legacy-dashboard'
  | 'open-enterprise-memory-admin'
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

type DashboardGalleryItemConfig = Omit<DashboardGalleryItem, 'title'> & {
  titleKey: string;
};

const DASHBOARD_GALLERY_ITEM_CONFIGS: DashboardGalleryItemConfig[] = [
  {
    id: 'ams-dashboard',
    titleKey: 'items?.amsIncidentManagement',
    route: '/home/dashboard/ams-incidents',
    openEvent: 'open-ams-dashboard',
    group: 'recent',
    thumbnailKind: 'ams',
  },
  {
    id: 'worklist',
    titleKey: 'items?.worklist',
    route: '/home/dashboard/worklist',
    openEvent: 'open-worklist',
    group: 'recent',
    thumbnailKind: 'worklist',
  },
  {
    id: 'user-dashboard',
    titleKey: 'items?.userDashboard',
    route: '/home/dashboard/user-dashboard',
    openEvent: 'open-legacy-dashboard',
    group: 'recent',
    thumbnailKind: 'marketplace',
  },
];

const MICRO_FRONTEND_TITLE_KEYS: Record<string, string> = {
  'enterprise-memory-admin': 'items?.enterpriseMemoryAdmin',
};

type DashboardGalleryProps = {
  isCanvasEmbedded?: boolean;
};

export function DashboardGallery({ isCanvasEmbedded = false }: DashboardGalleryProps) {
  const { t } = useTranslation('dashboard');
  const [activeTab, setActiveTab] = useState<DashboardGroup>('recent');
  const navigate = useNavigate();

  const showAmsDashboardTile = getBooleanConfig('VITE_CANVAS_AMS_DASHBOARD');
  const showEnterpriseMemoryDashboardTile = true;

  const allGalleryItems = useMemo<DashboardGalleryItem[]>(() => {
    const configItems: DashboardGalleryItem[] = DASHBOARD_GALLERY_ITEM_CONFIGS.map(
      ({ titleKey, ...rest }) => ({ ...rest, title: t(titleKey) }),
    );
    const mfItems: DashboardGalleryItem[] = getMicroFrontendGalleryItems().map((item) => ({
      ...item,
      title: MICRO_FRONTEND_TITLE_KEYS[item.id] ? t(MICRO_FRONTEND_TITLE_KEYS[item.id]) : item.title,
    }));
    return [...configItems, ...mfItems];
  }, [t]);

  const filterTabs = useMemo(
    () => [
      { id: 'recent' as DashboardGroup, label: t('filters?.recent') },
      { id: 'owned' as DashboardGroup, label: t('filters?.ownedByMe') },
      { id: 'shared' as DashboardGroup, label: t('filters?.sharedWithMe') },
    ],
    [t],
  );

  const dashboardItems = useMemo(() => {
    return allGalleryItems.filter((item) => {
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
      navigate(item.route, { state: { tabLabel: item.title } });
    }
  };

  return (
    <section className="h-full min-h-0 overflow-auto px-5 py-5 md:px-6 md:py-6">
      <header className="mb-6">
        <h1 className="text-dashboard-display font-medium tracking-tight text-text-primary">
          {t('header?.title')}
        </h1>
        <div className="mt-spacing-xs flex flex-wrap items-center gap-2 text-body-sm text-text-secondary">
          <span>{t('header?.subtitle')}</span>
          <span className="text-brand-teal">{t('header?.showMore')}</span>
        </div>
      </header>

      <div className="mb-6 flex items-center gap-spacing-xl border-b border-border-light">
        {filterTabs.map((tab) => {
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
          {t('emptyState?.noDashboards')}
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
