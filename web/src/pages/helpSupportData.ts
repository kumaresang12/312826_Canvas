import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  getHelpAssetThumbnail,
  getHelpAssetPreviewUrl,
  getHelpAssetVideoStreamUrl,
  listHelpAssets,
} from '../api/help-assets-api';

export type SupportTabId = 'user-guide' | 'product-walkthrough' | 'training';
export type FaqCategoryId =
  | 'getting-started'
  | 'chat'
  | 'projects'
  | 'journeys'
  | 'agent-mapping-execution'
  | 'human-in-the-loop-hitl'
  | 'execution-history-audit'
  | 'marketplace-favorites'
  | 'what-is-coming-after-mvp';

export interface ResourceCard {
  id: string;
  title: string;
  date: string;
  label: string;
  previewKind?: 'document' | 'video';
  objectKey?: string;
  contentType?: string;
  thumbnailUrl?: string;
  previewUrl?: string;
  downloadUrl?: string;
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export const SUPPORT_RESOURCES: Record<SupportTabId, ResourceCard[]> = {
  'user-guide': [],
  'product-walkthrough': [],
  training: [],
};

const SUPPORT_TAB_IDS: SupportTabId[] = ['user-guide', 'product-walkthrough', 'training'];

const FAQ_CATEGORY_IDS: FaqCategoryId[] = [
  'getting-started',
  'chat',
  'projects',
  'journeys',
  'agent-mapping-execution',
  'human-in-the-loop-hitl',
  'execution-history-audit',
  'marketplace-favorites',
  'what-is-coming-after-mvp',
];

const FAQ_ITEM_IDS_BY_CATEGORY: Record<FaqCategoryId, string[]> = {
  'getting-started': [
    'getting-started-access',
    'getting-started-who-can-use',
    'getting-started-login-trouble',
    'getting-started-landing-screen',
  ],
  chat: [
    'chat-primary-entry-point',
    'chat-three-modes',
    'chat-automatic-execution',
    'chat-session-context',
    'chat-structured-forms',
    'chat-model-selection',
  ],
  projects: [
    'projects-what-is-project',
    'projects-work-without-project',
    'projects-how-created',
    'projects-team-members',
    'projects-chat-history-access',
    'projects-removed-member-work',
  ],
  journeys: [
    'journeys-what-is-journey',
    'journeys-how-created',
    'journeys-lifecycle-states',
    'journeys-modify-after-start',
    'journeys-execution-triggers',
    'journeys-parallel-activities',
  ],
  'agent-mapping-execution': [
    'agent-mapping-what-is',
    'agent-mapping-how',
    'agent-mapping-sources',
    'agent-mapping-marketplace-vs-registry',
    'agent-mapping-execution-modes',
    'agent-mapping-failure',
  ],
  'human-in-the-loop-hitl': [
    'hitl-what-is-task',
    'hitl-how-will-i-know',
    'hitl-journey-while-pending',
  ],
  'execution-history-audit': [
    'execution-history-where-to-see',
    'execution-history-full-audit-trail',
    'execution-history-monitor-running',
    'execution-history-output-lineage',
  ],
  'marketplace-favorites': [
    'marketplace-what-is',
    'favorites-how-to-save',
  ],
  'what-is-coming-after-mvp': [
    'coming-after-mvp-dashboard',
    'coming-after-mvp-structured-content',
    'coming-after-mvp-worklist',
  ],
};

export const INITIAL_VISIBLE_RESOURCE_COUNT = 6;

const formatHelpAssetDate = (modified: string): string => {
  const parsedDate = new Date(modified);

  if (Number.isNaN(parsedDate.getTime())) {
    return modified;
  }

  return parsedDate
    .toLocaleDateString('en-US', {
      month: 'short',
      day: '2-digit',
      year: 'numeric',
    })
    .toUpperCase();
};

const getPreviewKind = (contentType?: string): ResourceCard['previewKind'] =>
  contentType?.toLowerCase().startsWith('video/') ? 'video' : 'document';

const PRODUCT_WALKTHROUGH_TITLE_ORDER = [
  'introduction',
  'platform fundamentals',
  'chat sessions',
  'projects',
  'journeys',
] as const;

const normalizeWalkthroughTitle = (title: string): string =>
  title
    .toLowerCase()
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const getWalkthroughOrderIndex = (title: string): number => {
  const normalized = normalizeWalkthroughTitle(title);
  const matchIndex = PRODUCT_WALKTHROUGH_TITLE_ORDER.findIndex((orderedTitle) =>
    normalized.includes(orderedTitle)
  );

  return matchIndex === -1 ? Number.MAX_SAFE_INTEGER : matchIndex;
};

const sortProductWalkthroughResources = (resources: ResourceCard[]): ResourceCard[] =>
  [...resources].sort((a, b) => {
    const orderDiff = getWalkthroughOrderIndex(a.title) - getWalkthroughOrderIndex(b.title);
    if (orderDiff !== 0) {
      return orderDiff;
    }

    return a.title.localeCompare(b.title);
  });

const mapHelpAssetsToResources = (
  assets: Partial<Record<SupportTabId, Array<{
    key: string;
    name: string;
    modified: string;
    content_type: string;
  }>>>,
  supportTabLabelById: Record<SupportTabId, string>
): Record<SupportTabId, ResourceCard[]> => ({
  'user-guide': (assets['user-guide'] ?? []).map((asset) => ({
    id: asset.key,
    objectKey: asset.key,
    title: asset.name,
    date: formatHelpAssetDate(asset.modified),
    label: supportTabLabelById['user-guide'],
    previewKind: getPreviewKind(asset.content_type),
    contentType: asset.content_type,
  })),
  'product-walkthrough': sortProductWalkthroughResources(
    (assets['product-walkthrough'] ?? []).map((asset) => ({
      id: asset.key,
      objectKey: asset.key,
      title: asset.name,
      date: formatHelpAssetDate(asset.modified),
      label: supportTabLabelById['product-walkthrough'],
      previewKind: getPreviewKind(asset.content_type),
      contentType: asset.content_type,
    }))
  ),
  training: (assets.training ?? []).map((asset) => ({
    id: asset.key,
    objectKey: asset.key,
    title: asset.name,
    date: formatHelpAssetDate(asset.modified),
    label: supportTabLabelById.training,
    previewKind: getPreviewKind(asset.content_type),
    contentType: asset.content_type,
  })),
});

export interface UseHelpSupportDataResult {
  supportTabLabels: Array<{ id: SupportTabId; label: string }>;
  faqCategoryLabels: Array<{ id: FaqCategoryId; label: string }>;
  faqContent: Record<FaqCategoryId, FaqItem[]>;
  bestPracticesMessage: string;
  initialVisibleResourceCount: number;
  supportResources: Record<SupportTabId, ResourceCard[]>;
  isLoadingAssets: boolean;
  busyResourceId: string | null;
  resolveResourceUrl: (resource: ResourceCard, inline: boolean) => Promise<string | undefined>;
  openResourcePreview: (resource: ResourceCard) => Promise<ResourceCard>;
  handleResourceDownload: (resource: ResourceCard) => Promise<string | undefined>;
}

export function useHelpSupportData(): UseHelpSupportDataResult {
  const { t } = useTranslation('help');
  const supportTabLabels = useMemo(
    () => SUPPORT_TAB_IDS.map((id) => ({ id, label: t(`tabs?.${id}`) })),
    [t]
  );
  const supportTabLabelById = useMemo(
    () =>
      supportTabLabels.reduce((labels, tab) => {
        labels[tab.id] = tab.label;
        return labels;
      }, {} as Record<SupportTabId, string>),
    [supportTabLabels]
  );
  const faqCategoryLabels = useMemo(
    () => FAQ_CATEGORY_IDS.map((id) => ({ id, label: t(`categories?.${id}`) })),
    [t]
  );
  const faqContent = useMemo(
    () =>
      FAQ_CATEGORY_IDS.reduce((acc, categoryId) => {
        acc[categoryId] = FAQ_ITEM_IDS_BY_CATEGORY[categoryId].map((itemId) => ({
          id: itemId,
          question: t(`faq?.items?.${itemId}?.question`),
          answer: t(`faq?.items?.${itemId}?.answer`),
        }));
        return acc;
      }, {} as Record<FaqCategoryId, FaqItem[]>),
    [t]
  );
  const bestPracticesMessage = t('bestPractices');

  const [supportResources, setSupportResources] = useState<Record<SupportTabId, ResourceCard[]>>(SUPPORT_RESOURCES);
  const [isLoadingAssets, setIsLoadingAssets] = useState<boolean>(true);
  const [busyResourceId, setBusyResourceId] = useState<string | null>(null);
  const previewUrlCacheRef = useRef<Map<string, string>>(new Map());
  const downloadUrlCacheRef = useRef<Map<string, string>>(new Map());
  const metadataThumbnailCacheRef = useRef<Map<string, string>>(new Map());
  const pendingThumbnailKeysRef = useRef<Set<string>>(new Set());
  const attemptedThumbnailKeysRef = useRef<Set<string>>(new Set());

  const mergeResourceUpdate = (resourceId: string, updates: Partial<ResourceCard>) => {
    setSupportResources((currentGroups) => {
      let didUpdate = false;
      const nextGroups = { ...currentGroups };

      (Object.keys(currentGroups) as SupportTabId[]).forEach((tabId) => {
        const resourceIndex = currentGroups[tabId].findIndex((resource) => resource.id === resourceId);
        if (resourceIndex === -1) {
          return;
        }

        const nextResources = [...currentGroups[tabId]];
        nextResources[resourceIndex] = {
          ...nextResources[resourceIndex],
          ...updates,
        };
        nextGroups[tabId] = nextResources;
        didUpdate = true;
      });

      return didUpdate ? nextGroups : currentGroups;
    });
  };

  const resolveResourceUrl = async (
    resource: ResourceCard,
    inline: boolean
  ): Promise<string | undefined> => {
    if (inline && resource.previewUrl) {
      return resource.previewUrl;
    }

    if (!inline && resource.downloadUrl) {
      return resource.downloadUrl;
    }

    if (!resource.objectKey) {
      return inline ? resource.previewUrl : resource.downloadUrl;
    }

    const cache = inline ? previewUrlCacheRef.current : downloadUrlCacheRef.current;
    const cachedUrl = cache.get(resource.objectKey);
    if (cachedUrl) {
      return cachedUrl;
    }

    // When fetching an inline preview for a PPTX/PPT file the backend serves a
    // converted PDF, so replace the extension in the object key accordingly.
    const apiObjectKey =
      inline
        ? resource.objectKey.replace(/\.pptx?$/i, '.pdf')
        : resource.objectKey;

    const resolvedUrl = await getHelpAssetPreviewUrl(apiObjectKey, { inline });
    cache.set(resource.objectKey, resolvedUrl);
    mergeResourceUpdate(resource.id, inline ? { previewUrl: resolvedUrl } : { downloadUrl: resolvedUrl });

    return resolvedUrl;
  };

  const openResourcePreview = async (resource: ResourceCard): Promise<ResourceCard> => {
    setBusyResourceId(resource.id);

    try {
      // For videos: use the same-origin backend stream URL with token in query string
      // so the <video> element doesn't need an Authorization header and avoids
      // cross-origin CSP issues with direct MinIO presigned URLs.
      if (resource.previewKind === 'video' && resource.objectKey) {
        const videoStreamUrl = getHelpAssetVideoStreamUrl(resource.objectKey);
        const nextPreviewUrl = videoStreamUrl ?? resource.previewUrl;

        return { ...resource, previewUrl: nextPreviewUrl };
      }

      const previewUrl = await resolveResourceUrl(resource, true);

      if (resource.previewKind === 'video') {
        return {
          ...resource,
          previewUrl,
        };
      }

      // PPTX/PPT files are served as PDF for inline preview (backend converts).
      // Override contentType so the preview modal renders PdfPreview, not PptxPreview.
      const isPptx = /\.pptx?$/i.test(resource.objectKey ?? '');
      return {
        ...resource,
        previewUrl,
        ...(isPptx ? { contentType: 'application/pdf' } : {}),
      };
    } finally {
      setBusyResourceId((current) => (current === resource.id ? null : current));
    }
  };

  const handleResourceDownload = async (resource: ResourceCard): Promise<string | undefined> => {
    setBusyResourceId(resource.id);

    try {
      return await resolveResourceUrl(resource, false);
    } finally {
      setBusyResourceId((current) => (current === resource.id ? null : current));
    }
  };

  useEffect(() => {
    let isCancelled = false;

    const loadHelpAssets = async () => {
      setIsLoadingAssets(true);

      try {
        const assets = await listHelpAssets();
        if (isCancelled) {
          return;
        }

        setSupportResources(mapHelpAssetsToResources(assets, supportTabLabelById));
      } catch (error) {
        if (!isCancelled) {
          console.error('Failed to load help assets', error);
          setSupportResources(SUPPORT_RESOURCES);
        }
      } finally {
        if (!isCancelled) {
          setIsLoadingAssets(false);
        }
      }
    };

    void loadHelpAssets();

    return () => {
      isCancelled = true;
    };
  }, [supportTabLabelById]);

  useEffect(() => {
    let isCancelled = false;

    const resourcesNeedingThumbnails = (Object.values(supportResources) as ResourceCard[][])
      .flat()
      .filter(
        (resource) =>
          Boolean(resource.objectKey) &&
          !resource.thumbnailUrl &&
          !attemptedThumbnailKeysRef.current.has(resource.objectKey as string) &&
          !metadataThumbnailCacheRef.current.has(resource.objectKey as string) &&
          !pendingThumbnailKeysRef.current.has(resource.objectKey as string)
      );

    if (resourcesNeedingThumbnails.length === 0) {
      return;
    }

    const hydrateCardThumbnails = async () => {
      resourcesNeedingThumbnails.forEach((resource) => {
        if (!resource.objectKey) {
          return;
        }

        attemptedThumbnailKeysRef.current.add(resource.objectKey);
        pendingThumbnailKeysRef.current.add(resource.objectKey);
      });

      const thumbnailResults = await Promise.allSettled(
        resourcesNeedingThumbnails.map(async (resource) => {
          if (!resource.objectKey) {
            return null;
          }

          const cachedThumbnail = metadataThumbnailCacheRef.current.get(resource.objectKey);
          if (cachedThumbnail) {
            return { resourceId: resource.id, thumbnailUrl: cachedThumbnail };
          }

          try {
            const thumbnailUrl = await getHelpAssetThumbnail(resource.objectKey);
            metadataThumbnailCacheRef.current.set(resource.objectKey, thumbnailUrl);
            return { resourceId: resource.id, thumbnailUrl };
          } catch {
            return null;
          } finally {
            pendingThumbnailKeysRef.current.delete(resource.objectKey);
          }
        })
      );

      if (isCancelled) {
        return;
      }

      thumbnailResults.forEach((result) => {
        if (result.status !== 'fulfilled' || !result.value) {
          return;
        }

        mergeResourceUpdate(result.value.resourceId, { thumbnailUrl: result.value.thumbnailUrl });
      });
    };

    void hydrateCardThumbnails();

    return () => {
      isCancelled = true;
    };
  }, [supportResources]);

  return {
    supportTabLabels,
    faqCategoryLabels,
    faqContent,
    bestPracticesMessage,
    initialVisibleResourceCount: INITIAL_VISIBLE_RESOURCE_COUNT,
    supportResources,
    isLoadingAssets,
    busyResourceId,
    resolveResourceUrl,
    openResourcePreview,
    handleResourceDownload,
  };
}