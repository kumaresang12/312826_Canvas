import { EllipseLoader, Toast } from '@reinvention-ai/canvas-core';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useGetFavorites, useUnfavorite, type UnfavoritePayload } from '../api/session-api';
import { useOpenFavoriteNavigation } from '../hooks/useOpenFavoriteNavigation';
import { useEntitySyncStore } from '../stores/useEntitySyncStore';
import { useFavoritesStore } from '../stores/useFavoritesStore';
import SearchIcon from '../icons/search.svg';

//type FavoriteKind = 'project' | 'chat_session' | 'marketplace';
type FavoriteKind = 'project' | 'chat_session' | 'marketplace' | 'agent' | 'tool';
type FavoritesTab = 'all' | FavoriteKind;

type FavoriteItem = {
  id: string;
  entity_type: FavoriteKind;
  project_id: string | null;
  agent_id: string | null;
  chat_session_id?: string | null;
  user_id: string;
  is_favorite: boolean;
  last_accessed: string;
  title: string;
  tool_id?: string | null;
  description?: string | null;
  client_name?: string | null;
  agent_name?: string | null;
  project_name?: string | null;
  entity_created_at: string | null;
  entity_updated_at: string | null;
  favorite_created_at?: string | null;
  tool_name?: string | null;
  rating?: string;
  price?: string;
  created_at: string;
};

type FavoritesSortOption = 'most-recently-favorited' | 'last-accessed';
type MarketplaceFilterOption = 'all' | 'agents' | 'tools' | 'mcps';
type RemoveToastState = { title: string; message: string; variant?: 'info' | 'error' };

const GRID_GAP_PX = 20;
const ESTIMATED_CARD_HEIGHT_PX = 320;
const VIRTUAL_OVERSCAN_ROWS = 2;

const SORT_OPTION_ORDER: FavoritesSortOption[] = ['most-recently-favorited', 'last-accessed'];
const MARKETPLACE_FILTER_ORDER: MarketplaceFilterOption[] = ['all', 'agents', 'tools', 'mcps'];

function parseDateValue(value?: string): number {
  if (!value) {
    return Number.NEGATIVE_INFINITY;
  }
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? Number.NEGATIVE_INFINITY : parsed;
}

function getCreatedAtForSort(item: FavoriteItem): string | undefined {
  if (item.created_at?.trim()) {
    return item.created_at;
  }
  if (typeof item.entity_created_at === 'string' && item.entity_created_at.trim()) {
    return item.entity_created_at;
  }
  return undefined;
}

function getSortTimestamp(item: FavoriteItem, sortBy: FavoritesSortOption): number {
  if (sortBy === 'last-accessed') {
    return parseDateValue(
      item.entity_created_at || item.entity_updated_at || getCreatedAtForSort(item)
    );
  }

  return parseDateValue(item.favorite_created_at ?? undefined);
}

const ALL_TAB_ENTITY_ORDER: Record<FavoriteKind, number> = {
  project: 0,
  chat_session: 1,
  agent: 2,
  tool: 3,
  marketplace: 4,
};

const TAB_LABELS = {
  all: 'all',
  project: 'project',
  chat_session: 'chatSession',
} as const;

function hasText(value?: string | null): value is string {
  return Boolean(value?.trim());
}

function getMetadataBadges(
  item: FavoriteItem,
  tPages: (key: string) => string
): Array<{ label: string; value: string; style: React.CSSProperties }> {
  const badges: Array<{ label: string; value: string; style: React.CSSProperties }> = [];

  if (hasText(item.agent_name)) {
    badges.push({
      label: tPages('favorites?.metadata?.agentName'),
      value: item.agent_name.trim(),
      style: {
        backgroundColor: 'rgb(218, 241, 239)',
        color: 'rgb(42, 111, 105)',
      },
    });
  }

  if (hasText(item.project_name)) {
    badges.push({
      label: tPages('favorites?.metadata?.projectName'),
      value: item.project_name.trim(),
      style: {
        backgroundColor: 'rgb(250, 233, 209)',
        color: 'rgb(143, 98, 36)',
      },
    });
  }

  if (hasText(item.client_name)) {
    badges.push({
      label: tPages('favorites?.metadata?.clientName'),
      value: item.client_name.trim(),
      style: {
        backgroundColor: 'rgb(235, 224, 245)',
        color: 'rgb(102, 61, 143)',
      },
    });
  }

  if (hasText(item.tool_name)) {
    badges.push({
      label: tPages('favorites?.metadata?.toolName'),
      value: item.tool_name.trim(),
      style: {
        backgroundColor: 'rgb(249 220 220)',
        color: 'rgb(153, 51, 51)',
      },
    });
  }

  if (!hasText(item.project_id)) {
    badges.push({
      label: tPages('favorites?.metadata?.standalone'),
      value: tPages('favorites?.metadata?.independent'),
      style: {
        backgroundColor: 'rgb(243, 245, 247)',
        color: 'rgb(117 120 122)',
      },
    });
  }

  return badges;
}

const FavoritesPage: React.FC = () => {
  const { t } = useTranslation('status');
  const { t: tEmpty } = useTranslation('emptyState');
  const { t: tPages } = useTranslation('pages');
  const { openFavorite } = useOpenFavoriteNavigation();
  const [activeTab, setActiveTab] = useState<FavoritesTab>('all');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<FavoritesSortOption | null>(null);
  const [marketplaceFilter, setMarketplaceFilter] = useState<MarketplaceFilterOption>('agents');
  const [favorites, setFavorites] = useState<FavoriteItem[]>([]);
  const [loading, setLoading] = useState(true);
  const getFavorites = useGetFavorites();
  const unfavorite = useUnfavorite();
  const favoritesVersion = useFavoritesStore((s) => s.version);
  const [initialVersion] = useState(favoritesVersion);
  const [removeToast, setRemoveToast] = useState<RemoveToastState | null>(null);
  const cardsScrollContainerRef = useRef<HTMLDivElement>(null);
  const [cardsContainerWidth, setCardsContainerWidth] = useState(0);
  const [cardsViewportHeight, setCardsViewportHeight] = useState(0);
  const [cardsScrollTop, setCardsScrollTop] = useState(0);
  const [hoveredCardId, setHoveredCardId] = useState<string | null>(null);
  const projectSyncVersion = useEntitySyncStore((s) => s.projectSyncVersion);
  const chatSyncVersion = useEntitySyncStore((s) => s.chatSyncVersion);
  const lastProjectUpdate = useEntitySyncStore((s) => s.lastProjectUpdate);
  const lastChatUpdate = useEntitySyncStore((s) => s.lastChatUpdate);

  // Immediately remove deleted project's favorites from local state without waiting for API re-fetch.
  useEffect(() => {
    if (!lastProjectUpdate || lastProjectUpdate.kind !== 'deleted') return;
    setFavorites((prev) =>
      prev.filter(
        (item) => !(item.entity_type === 'project' && item.project_id === lastProjectUpdate.projectId)
      )
    );
  }, [lastProjectUpdate]);

  useEffect(() => {
    if (!lastChatUpdate) return;
    if (lastChatUpdate.kind === 'deleted') {
      setFavorites((prev) =>
        prev.filter(
          (item) => !(item.entity_type === 'chat_session' && item.chat_session_id === lastChatUpdate.chatId)
        )
      );
      return;
    }
    if (lastChatUpdate.kind === 'renamed') {
      setFavorites((prev) =>
        prev.map((item) =>
          item.entity_type === 'chat_session' && item.chat_session_id === lastChatUpdate.chatId
            ? { ...item, title: lastChatUpdate.title }
            : item
        )
      );
    }
  }, [lastChatUpdate]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getFavorites()
      .then((items) => {
        console.info('[FavoritesPage] Favorites API response:', items);
        if (!cancelled) {
          setFavorites(items as FavoriteItem[]);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          const message =
            err instanceof Error
              ? err.message
              : tPages('favorites?.messages?.failedToLoadFavorites');
          console.info('[FavoritesPage] Failed to fetch favorites:', message);
        }
      }).finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [getFavorites]);

  // Re-fetch when another component toggles a favorite (version changes after initial mount).
  useEffect(() => {
    if (favoritesVersion === initialVersion) return;
    let cancelled = false;
    setLoading(true);
    getFavorites()
      .then((items) => {
        if (!cancelled) setFavorites(items as FavoriteItem[]);
      })
      .catch(() => {}).finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [favoritesVersion, initialVersion, getFavorites]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getFavorites()
      .then((items) => {
        if (!cancelled) setFavorites(items as FavoriteItem[]);
      })
      .catch((error) => {
        const message =
          error instanceof Error
            ? error.message
            : tPages('favorites?.messages?.failedToRefreshFavorites');
        console.error('[FavoritesPage] Error refreshing favorites:', message);
      }).finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [getFavorites, projectSyncVersion, chatSyncVersion]);

  const removeFavorite = async (item: FavoriteItem) => {
    const labelByEntityType: Record<FavoriteKind, string> = {
      project: tPages('favorites?.entityLabel?.project'),
      chat_session: tPages('favorites?.entityLabel?.chatSession'),
      agent: tPages('favorites?.entityLabel?.agent'),
      tool: tPages('favorites?.entityLabel?.tool'),
      marketplace: tPages('favorites?.entityLabel?.marketplace'),
    };
    const label = labelByEntityType[item.entity_type] ?? tPages('favorites?.entityLabel?.default');
    const displayTitle = item.title?.trim() || tPages('favorites?.messages?.untitled');
    const truncatedTitle =
      displayTitle.length > 28 ? `${displayTitle.slice(0, 28)}...` : displayTitle;

    try {
      // Build payload based on entity type
      let payload: UnfavoritePayload | null = null;
      if (item.entity_type === 'project' && item.project_id) {
        payload = {
          entity_type: 'project',
          project_id: item.project_id,
          flag: false,
        } as const satisfies UnfavoritePayload;
      } else if (item.entity_type === 'chat_session' && item.chat_session_id) {
        payload = {
          entity_type: 'chat_session',
          chat_session_id: item.chat_session_id,
          flag: false,
        } as const satisfies UnfavoritePayload;
      } else {
        // For other entity types (agent, tool, etc), we would need additional logic
        // For now, just remove from local state
        setFavorites((prev) => prev.filter((i) => i.id !== item.id));
        setRemoveToast({
          title: `${label}: ${truncatedTitle}`,
          message: tPages('favorites?.messages?.removedFromFavorites'),
          variant: 'info',
        });
        return;
      }

      // Call API to unfavorite
      if (payload) {
        await unfavorite(payload);
      }
      console.info('[FavoritesPage] Item unfavorited:', item.id);

      // Remove from local state after API success
      setFavorites((prev) => prev.filter((i) => i.id !== item.id));
      setRemoveToast({
        title: `${label}: ${truncatedTitle}`,
        message: tPages('favorites?.messages?.removedFromFavorites'),
        variant: 'info',
      });
      if (payload?.entity_type === 'project' && payload.project_id) {
        useFavoritesStore.getState().toggle('project', payload.project_id, false);
      } else if (payload?.entity_type === 'chat_session' && payload.chat_session_id) {
        useFavoritesStore.getState().toggle('chat_session', payload.chat_session_id, false);
      }
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : tPages('favorites?.messages?.failedToRemoveFavorite');
      console.error('[FavoritesPage] Failed to unfavorite:', message);
      setRemoveToast({
        title: `${label}: ${truncatedTitle}`,
        message: tPages('favorites?.messages?.failedToRemoveFavorites'),
        variant: 'error',
      });
    }
  };
  const [isSortMenuOpen, setIsSortMenuOpen] = useState(false);
  const sortMenuRef = useRef<HTMLDivElement>(null);
  const [isMarketplaceMenuOpen, setIsMarketplaceMenuOpen] = useState(false);
  const marketplaceMenuRef = useRef<HTMLDivElement>(null);
  const isMarketplaceTabActive = activeTab === 'marketplace';
  const sortOptions: Record<FavoritesSortOption, string> = {
    'most-recently-favorited': tPages('favorites?.sortOptions?.mostRecentlyFavorited'),
    'last-accessed': tPages('favorites?.sortOptions?.lastAccessed'),
  };
  const marketplaceFilterOptions: Record<MarketplaceFilterOption, string> = {
    all: tPages('favorites?.marketplaceFilterOptions?.all'),
    agents: tPages('favorites?.marketplaceFilterOptions?.agents'),
    tools: tPages('favorites?.marketplaceFilterOptions?.tools'),
    mcps: tPages('favorites?.marketplaceFilterOptions?.mcps'),
  };

  useEffect(() => {
    if (!isSortMenuOpen) {
      return;
    }

    const handleClickOutside = (event: MouseEvent) => {
      if (!sortMenuRef.current?.contains(event.target as Node)) {
        setIsSortMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isSortMenuOpen]);

  useEffect(() => {
    if (!isMarketplaceMenuOpen) {
      return;
    }

    const handleClickOutside = (event: MouseEvent) => {
      if (!marketplaceMenuRef.current?.contains(event.target as Node)) {
        setIsMarketplaceMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isMarketplaceMenuOpen]);

  useEffect(() => {
    if (!isMarketplaceTabActive) {
      setIsMarketplaceMenuOpen(false);
    }
  }, [isMarketplaceTabActive]);

  const counts = useMemo(() => {
    const project = favorites.filter((i) => i.entity_type === 'project').length;
    const chatSession = favorites.filter((i) => i.entity_type === 'chat_session').length;
    const marketplace = favorites.filter((i) => i.entity_type === 'marketplace').length;
    return {
      all: favorites.length,
      project,
      chat_session: chatSession,
      marketplace,
    } as const;
  }, [favorites]);

  const visibleItems = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    const filteredByTab = favorites.filter((item) => {
      if (activeTab === 'all') {
        return true;
      }

      if (activeTab === 'project') {
        return item.entity_type === 'project' && hasText(item.project_id);
      }

      if (activeTab === 'chat_session') {
        return item.entity_type === 'chat_session' && hasText(item.chat_session_id);
      }

      return item.entity_type === activeTab;
    });
    const effectiveSortBy: FavoritesSortOption | null =
      activeTab === 'all' ? sortBy : (sortBy ?? 'most-recently-favorited');

    const filtered = !normalizedQuery
      ? filteredByTab
      : filteredByTab.filter((i) => {
          const haystack =
            `${i.title} ${i.description ?? ''} ${i['client_name'] ?? ''} ${i['project_name'] ?? ''}`
              .toLowerCase()
              .trim();
          return haystack.includes(normalizedQuery);
        });

    const sorted = [...filtered].sort((a, b) => {
      if (activeTab === 'all' && !effectiveSortBy) {
        const entityOrder =
          ALL_TAB_ENTITY_ORDER[a.entity_type] - ALL_TAB_ENTITY_ORDER[b.entity_type];
        if (entityOrder !== 0) {
          return entityOrder;
        }
      }

      if (effectiveSortBy) {
        const primary = getSortTimestamp(b, effectiveSortBy) - getSortTimestamp(a, effectiveSortBy);
        if (primary !== 0) {
          return primary;
        }
      }
      // Keep ordering predictable when timestamps are identical.
      const secondary =
        parseDateValue(getCreatedAtForSort(b)) - parseDateValue(getCreatedAtForSort(a));
      if (secondary !== 0) {
        return secondary;
      }

      return a.title.localeCompare(b.title);
    });

    return sorted;
  }, [activeTab, favorites, query, sortBy]);

  useEffect(() => {
    const element = cardsScrollContainerRef.current;
    if (!element) {
      return;
    }

    const updateSize = () => {
      setCardsContainerWidth(element.clientWidth);
      setCardsViewportHeight(element.clientHeight);
    };

    updateSize();

    const observer = new ResizeObserver(() => {
      updateSize();
    });
    observer.observe(element);

    return () => {
      observer.disconnect();
    };
  }, []);

  const cardsColumnCount = useMemo(() => {
    if (cardsContainerWidth >= 1280) {
      return 3;
    }
    if (cardsContainerWidth >= 768) {
      return 2;
    }
    return 1;
  }, [cardsContainerWidth]);

  const totalCardRows = useMemo(() => {
    if (visibleItems.length === 0) {
      return 0;
    }
    return Math.ceil(visibleItems.length / cardsColumnCount);
  }, [cardsColumnCount, visibleItems.length]);

  const shouldVirtualizeCards = totalCardRows > 2;

  const cardsRowHeight = ESTIMATED_CARD_HEIGHT_PX + GRID_GAP_PX;
  const unclampedVisibleCardsStartRow = Math.max(
    0,
    Math.floor(cardsScrollTop / cardsRowHeight) - VIRTUAL_OVERSCAN_ROWS
  );
  const visibleCardsRowCount = Math.max(
    1,
    Math.ceil(cardsViewportHeight / cardsRowHeight) + VIRTUAL_OVERSCAN_ROWS * 2
  );
  const maxVisibleCardsStartRow = Math.max(0, totalCardRows - visibleCardsRowCount);
  const visibleCardsStartRow = Math.min(unclampedVisibleCardsStartRow, maxVisibleCardsStartRow);
  const visibleCardsEndRow = Math.min(totalCardRows, visibleCardsStartRow + visibleCardsRowCount);

  const firstVisibleCardIndex = visibleCardsStartRow * cardsColumnCount;
  const lastVisibleCardIndex = Math.min(visibleItems.length, visibleCardsEndRow * cardsColumnCount);

  const cardsToRender = shouldVirtualizeCards
    ? visibleItems.slice(firstVisibleCardIndex, lastVisibleCardIndex)
    : visibleItems;

  const topVirtualSpacerHeight = shouldVirtualizeCards ? visibleCardsStartRow * cardsRowHeight : 0;
  const bottomVirtualSpacerHeight = shouldVirtualizeCards
    ? Math.max(0, (totalCardRows - visibleCardsEndRow) * cardsRowHeight)
    : 0;

  useEffect(() => {
    const element = cardsScrollContainerRef.current;
    if (!element) {
      return;
    }

    element.scrollTop = 0;
    setCardsScrollTop(0);
  }, [activeTab, query, sortBy, marketplaceFilter]);

  useEffect(() => {
    const element = cardsScrollContainerRef.current;
    if (!element || !shouldVirtualizeCards) {
      return;
    }

    const maxScrollTop = Math.max(0, totalCardRows * cardsRowHeight - cardsViewportHeight);
    if (element.scrollTop > maxScrollTop) {
      element.scrollTop = maxScrollTop;
      setCardsScrollTop(maxScrollTop);
    }
  }, [cardsRowHeight, cardsViewportHeight, shouldVirtualizeCards, totalCardRows]);

  const renderFavoriteCard = (item: FavoriteItem) => (
    <div
      key={item.id}
      className="relative flex w-full flex-col rounded-lg border border-border-default bg-bg-white p-6 pr-14 shadow-sm transition-[border-color,box-shadow] hover:border-accent-teal hover:shadow-card"
      role="button"
      tabIndex={0}
      onMouseEnter={() => setHoveredCardId(item.id)}
      onMouseLeave={() => setHoveredCardId((prev) => (prev === item.id ? null : prev))}
      onClick={() => void openFavorite(item)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          void openFavorite(item);
        }
      }}
    >
      <div
        className={`pointer-events-none absolute right-5 top-1/2 -translate-y-1/2 transition-opacity duration-200 ${hoveredCardId === item.id ? 'opacity-100' : 'opacity-0'}`}
        aria-hidden="true"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-4 w-4 text-text-primary"
        >
          <path d="M5 12h14" />
          <path d="m12 5 7 7-7 7" />
        </svg>
      </div>

      <div className="absolute right-5 top-5">
        <button
          type="button"
          className="inline-flex items-center justify-center rounded-md p-1.5 text-accent-teal hover:bg-bg-muted transition-colors"
          aria-label={tPages('favorites?.aria?.removeFromFavorites')}
          onClick={(event) => {
            event.stopPropagation();
            removeFavorite(item);
          }}
        >
          <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
            <path d="M7 3h10a2 2 0 012 2v16l-7-4-7 4V5a2 2 0 012-2z" />
          </svg>
        </button>
      </div>

      <div className="mb-5 flex items-start">
        <div className="flex size-11 items-center justify-center rounded-lg bg-bg-muted">
          <svg
            viewBox="0 0 24 24"
            width="20"
            height="20"
            fill="none"
            aria-hidden="true"
            className="text-icon-default"
          >
            {item.entity_type === 'chat_session' ? (
              <path
                d="M17.5 12.5C17.5 12.942 17.3244 13.366 17.0118 13.6785C16.6993 13.9911 16.2754 14.1667 15.8333 14.1667H5.83333L2.5 17.5V4.16667C2.5 3.72464 2.67559 3.30072 2.98816 2.98816C3.30072 2.67559 3.72464 2.5 4.16667 2.5H15.8333C16.2754 2.5 16.6993 2.67559 17.0118 2.98816C17.3244 3.30072 17.5 3.72464 17.5 4.16667V12.5Z"
                stroke="currentColor"
                strokeWidth="1.3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ) : item.entity_type === 'project' ? (
              <path
                d="M4.9974 11.6667L6.2474 9.25002C6.38329 8.98014 6.59 8.75227 6.8454 8.59081C7.10081 8.42934 7.39531 8.34035 7.6974 8.33335H16.6641M16.6641 8.33335C16.9187 8.33291 17.17 8.3908 17.3988 8.50259C17.6275 8.61438 17.8276 8.77709 17.9837 8.97824C18.1398 9.17939 18.2477 9.41363 18.2992 9.66298C18.3507 9.91233 18.3444 10.1702 18.2807 10.4167L16.9974 15.4167C16.9045 15.7763 16.6942 16.0946 16.3998 16.3211C16.1054 16.5476 15.7438 16.6692 15.3724 16.6667H3.33073C2.8887 16.6667 2.46478 16.4911 2.15222 16.1785C1.83966 15.866 1.66406 15.442 1.66406 15V4.16669C1.66406 3.72466 1.83966 3.30073 2.15222 2.98817C2.46478 2.67561 2.8887 2.50002 3.33073 2.50002H6.58073C6.85947 2.49729 7.13444 2.56451 7.38048 2.69554C7.62652 2.82656 7.83576 3.01721 7.98906 3.25002L8.66406 4.25002C8.81582 4.48046 9.02242 4.66962 9.26531 4.80052C9.50821 4.93142 9.7798 4.99997 10.0557 5.00002H14.9974C15.4394 5.00002 15.8633 5.17561 16.1759 5.48817C16.4885 5.80073 16.6641 6.22466 16.6641 6.66669V8.33335Z"
                stroke="currentColor"
                strokeWidth="1.3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ) : item.entity_type === 'agent' ? (
              <>
                <rect
                  x="4.48125"
                  y="1.7"
                  width="11.0444"
                  height="7.48889"
                  rx="3.74444"
                  stroke="#1B203C"
                  strokeWidth="1.4"
                />
                <rect
                  x="2.7"
                  y="12.367"
                  width="14.6"
                  height="5.71111"
                  rx="2.85556"
                  stroke="#1B203C"
                  strokeWidth="1.4"
                />
                <rect
                  x="7.78038"
                  y="5.00011"
                  width="0.888889"
                  height="0.888889"
                  rx="0.444444"
                  fill="#1B203C"
                  stroke="#1B203C"
                  strokeWidth="0.888889"
                />
                <rect
                  x="11.3351"
                  y="5.00011"
                  width="0.888889"
                  height="0.888889"
                  rx="0.444444"
                  fill="#1B203C"
                  stroke="#1B203C"
                  strokeWidth="0.888889"
                />
              </>
            ) : item.entity_type === 'tool' ? (
              <path
                xmlns="http://www.w3.org/2000/svg"
                d="M4.9974 4.99984L8.7474 8.74984M4.9974 4.99984H2.4974L1.66406 2.49984L2.4974 1.6665L4.9974 2.49984V4.99984ZM16.0466 2.28401L13.8569 4.47369C13.5269 4.80371 13.3618 4.96872 13.3 5.15899C13.2456 5.32636 13.2456 5.50665 13.3 5.67402C13.3618 5.86429 13.5269 6.0293 13.8569 6.35931L14.0546 6.55703C14.3846 6.88704 14.5496 7.05205 14.7399 7.11387C14.9073 7.16825 15.0875 7.16825 15.2549 7.11387C15.4452 7.05205 15.6102 6.88704 15.9402 6.55703L17.9885 4.50877C18.2091 5.04557 18.3307 5.6335 18.3307 6.24984C18.3307 8.78114 16.2787 10.8332 13.7474 10.8332C13.4422 10.8332 13.144 10.8033 12.8555 10.7464C12.4504 10.6666 12.2478 10.6266 12.1251 10.6388C11.9945 10.6518 11.9302 10.6714 11.8145 10.7333C11.7057 10.7915 11.5965 10.9007 11.3783 11.119L5.41406 17.0832C4.72371 17.7735 3.60442 17.7735 2.91406 17.0832C2.22371 16.3928 2.22371 15.2735 2.91406 14.5832L8.87825 8.61898C9.09654 8.40069 9.20568 8.29155 9.26391 8.18274C9.32581 8.06707 9.34539 8.00273 9.35839 7.87218C9.37063 7.74938 9.33068 7.54682 9.25078 7.1417C9.19389 6.85322 9.16406 6.55501 9.16406 6.24984C9.16406 3.71853 11.2161 1.6665 13.7474 1.6665C14.5853 1.6665 15.3707 1.89136 16.0466 2.28401ZM9.99744 12.4998L14.5807 17.0831C15.2711 17.7734 16.3904 17.7734 17.0807 17.0831C17.7711 16.3927 17.7711 15.2734 17.0807 14.5831L13.3102 10.8126C13.0432 10.7873 12.783 10.7392 12.5314 10.6701C12.2072 10.5811 11.8515 10.6457 11.6138 10.8835L9.99744 12.4998Z"
                stroke="#1B203C"
                strokeWidth="1.33333"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ) : (
              <g>
                <circle cx="12" cy="8" r="3" fill="currentColor" opacity="0.8" />
                <path
                  d="M12 14C8.5 14 5.5 15.5 5.5 17.5V20H18.5V17.5C18.5 15.5 15.5 14 12 14Z"
                  fill="currentColor"
                  opacity="0.8"
                />
              </g>
            )}
          </svg>
        </div>
      </div>

      <h3 className="mb-2 text-[14px] font-normal leading-tight tracking-[-0.16px] text-text-primary">
        {item.title?.trim() || tPages('favorites?.messages?.untitledFallback')}
      </h3>
      <p className="mb-2 line-clamp-2 truncate text-[12px] leading-relaxed text-text-secondary">
        {item.description?.trim() || tPages('favorites?.messages?.noDescriptionAvailable')}
      </p>
      {item.favorite_created_at && (
        <p className="mb-4 text-[12px] text-text-tertiary">
          {tPages('favorites?.messages?.lastAccessDate')}{' '}
          {new Date(item.favorite_created_at).toLocaleDateString('en-GB', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
          })}
        </p>
      )}

      <div className="mt-auto flex items-center justify-between gap-3 sm:flex-row sm:gap-0">
        <div className="min-w-0 flex flex-wrap items-center gap-2">
          {getMetadataBadges(item, tPages).map(({ label, value, style }) => (
            <span key={`${label}-${value}`} className="group relative inline-flex" tabIndex={0}>
              <span
                className="inline-flex max-w-[131px] max-h-[24px] items-center rounded-md px-3 py-1 text-[11px] font-normal"
                style={style}
              >
                <span className="truncate">{value}</span>
              </span>
              <span className="pointer-events-none absolute left-0 top-full z-20 mt-2 hidden whitespace-nowrap rounded-md border border-border-default bg-bg-white px-3 py-1.5 text-[14px] text-text-secondary shadow-card group-hover:block group-focus-within:block">
                <span className="font-medium text-text-primary">{label}:</span> {value}
              </span>
            </span>
          ))}
        </div>

        {(!!item.rating || !!item.price) && (
          <div className="flex items-center justify-end gap-3 whitespace-nowrap text-[12px] text-text-tertiary">
            {!!item.rating && (
              <span className="inline-flex items-center gap-1">
                <svg
                  viewBox="0 0 24 24"
                  width="14"
                  height="14"
                  aria-hidden="true"
                  className="text-accent-gold"
                >
                  <path
                    fill="currentColor"
                    d="M12 17.3l-6.18 3.25 1.18-6.88L2 8.97l6.91-1 3.09-6.27 3.09 6.27 6.91 1-5 4.7 1.18 6.88z"
                  />
                </svg>
                <span className="text-text-secondary">{item.rating}</span>
              </span>
            )}
            {!!item.price && (
              <span className="inline-flex items-center rounded-full border border-border-default bg-bg-white px-3 py-1 text-[12px] font-medium text-text-secondary">
                {item.price}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="w-full h-full min-h-0 relative">
      <div className="flex h-full flex-col overflow-hidden bg-bg-default font-sans">
        {/* Header */}
        <div className="flex items-start justify-between px-8 pt-5">
          <header>
            <h1 className="text-[28px] font-normal text-text-primary">
              {tPages('favorites?.title')}
            </h1>
            <p className="text-sm leading-5 text-text-secondary">
              {tPages('favorites?.subtitle')}
            </p>
          </header>
        </div>

        {/* Search + Sort */}
        <div className="flex items-center gap-3 px-8 py-5">
          <div className="relative flex-1 max-w-[520px]">
            <img
              src={SearchIcon}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4"
              alt=""
              aria-hidden
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={tPages('favorites?.searchPlaceholder')}
              className="w-full rounded-lg border border-border-default bg-bg-white py-2.5 pl-11 pr-4 text-[15px] text-text-primary placeholder-text-secondary focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>
          <div className="relative" ref={sortMenuRef}>
            <button
              type="button"
              className="h-[42px] w-[42px] inline-flex items-center justify-center rounded-lg border border-border-default bg-bg-white text-text-secondary hover:bg-bg-muted hover:text-text-primary transition-colors"
              aria-label={tPages('favorites?.aria?.sortBy')}
              aria-haspopup="menu"
              aria-expanded={isSortMenuOpen}
              onClick={() => setIsSortMenuOpen((prev) => !prev)}
            >
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">
                <path
                  d="M8 4v16M8 20l-3-3M8 20l3-3"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M16 20V4M16 4l-3 3M16 4l3 3"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
            {isSortMenuOpen && (
              <div
                className="absolute left-0 top-[calc(100%+8px)] z-20 min-w-[210px] rounded-lg border border-border-default bg-bg-white p-2 shadow-card"
                role="menu"
                  aria-label={tPages('favorites?.aria?.sortOptions')}
              >
                <p className="px-2 pb-2 pt-1 text-[14px] font-medium text-text-primary">
                  {tPages('favorites?.sortBy')}
                </p>
                {SORT_OPTION_ORDER.map((option) => {
                  const isSelected = option === sortBy;
                  return (
                    <button
                      key={option}
                      type="button"
                      role="menuitemradio"
                      aria-checked={isSelected}
                      onClick={() => {
                        setSortBy(option);
                        setIsSortMenuOpen(false);
                      }}
                      className="flex w-full items-center justify-between rounded-md px-2 py-2 text-left text-[12px] text-text-primary hover:bg-bg-muted"
                    >
                      <span>{sortOptions[option]}</span>
                      {isSelected && (
                        <svg
                          viewBox="0 0 24 24"
                          width="16"
                          height="16"
                          fill="none"
                          aria-hidden="true"
                          className="text-text-primary"
                        >
                          <path
                            d="M6 12.5l3.2 3.2L18 7.9"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Tabs */}
        <div className="flex items-center justify-between gap-4 px-8">
          <div className="flex items-center gap-10">
            {(Object.keys(TAB_LABELS) as Array<keyof typeof TAB_LABELS>).map((tab) => {
              const isActive = activeTab === tab;
              const count = counts[tab];
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab);
                    if (tab === 'all') {
                      setSortBy(null);
                    }
                    else if (tab === 'project' || tab === 'chat_session') {
                      setSortBy('most-recently-favorited');
                    }
                  }}
                  className={`relative pb-4 text-[14px] font-medium transition-colors ${
                    isActive ? 'text-text-primary' : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  {tPages(`favorites?.tabs?.${TAB_LABELS[tab]}`)}{' '}
                  <span className="ml-1.5 inline-flex items-center justify-center px-2 py-0.5 bg-bg-muted rounded-full">
                    <span
                      className={`text-center text-[12px] font-medium leading-4 ${isActive ? 'text-text-primary' : 'text-text-secondary'}`}
                    >
                      {count.toString().padStart(2, '0')}
                    </span>
                  </span>
                  {isActive && (
                    <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-accent-teal" />
                  )}
                </button>
              );
            })}
          </div>

          {isMarketplaceTabActive && (
            <div className="relative pb-2" ref={marketplaceMenuRef}>
              <button
                type="button"
                className="h-[36px] min-w-[138px] inline-flex items-center justify-between gap-3 rounded-lg border border-border-default bg-bg-white px-4 text-[14px] leading-none text-text-primary hover:bg-bg-muted transition-colors"
                aria-label={tPages('favorites?.marketplaceFilterLabel')}
                aria-haspopup="menu"
                aria-expanded={isMarketplaceMenuOpen}
                onClick={() => setIsMarketplaceMenuOpen((prev) => !prev)}
              >
                <span>{marketplaceFilterOptions[marketplaceFilter]}</span>
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" aria-hidden="true">
                  <path
                    d="M7 10l5 5 5-5"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>

              {isMarketplaceMenuOpen && (
                <div
                  className="absolute right-0 top-[100%] z-20 min-w-[150px] rounded-lg border border-border-default bg-bg-white p-1.5 shadow-card"
                  role="menu"
                  aria-label={tPages('favorites?.aria?.marketplaceFilterOptions')}
                >
                  {MARKETPLACE_FILTER_ORDER.map((option) => {
                    const isSelected = option === marketplaceFilter;

                    return (
                      <button
                        key={option}
                        type="button"
                        role="menuitemradio"
                        aria-checked={isSelected}
                        onClick={() => {
                          setMarketplaceFilter(option);
                          setIsMarketplaceMenuOpen(false);
                        }}
                        className={`flex w-full items-center justify-between rounded-md px-2 py-2 text-left text-[12px] leading-none text-text-primary hover:bg-bg-muted ${isSelected ? 'bg-bg-muted' : ''}`}
                      >
                        <span>{marketplaceFilterOptions[option]}</span>
                        {isSelected && (
                          <svg
                            viewBox="0 0 24 24"
                            width="16"
                            height="16"
                            fill="none"
                            aria-hidden="true"
                          >
                            <path
                              d="M6 12.5l3.2 3.2L18 7.9"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="px-8">
          <hr className="border-border-muted" />
        </div>

        {/* Cards */}
        <div
          ref={cardsScrollContainerRef}
          className="flex-1 overflow-auto px-8 py-6"
          onScroll={(event) => {
            setCardsScrollTop(event.currentTarget.scrollTop);
          }}
        >
           {loading ? (
            <div
              className="flex min-h-full flex-col items-center justify-center py-16"
              role="status"
              aria-busy="true"
              aria-label={t('loading?.favoritesAria')}
            >
              <EllipseLoader />
              <p className="mt-4 text-[13px] text-text-secondary">{t('loading?.favorites')}</p>
            </div>
          ) :
          visibleItems.length === 0 ? (
            <div className="flex min-h-full items-center justify-center py-16">
              <div className="flex max-w-md flex-col items-center text-center">
                <div className="mb-7 inline-flex h-[84px] w-[84px] items-center justify-center rounded-2xl bg-bg-muted">
                  <svg viewBox="0 0 24 24" width="34" height="34" fill="none" aria-hidden="true">
                    <path
                      d="M12 4l6.5 3.3L12 10.6 5.5 7.3 12 4zM5.5 11.1 12 14.4l6.5-3.3M5.5 14.9 12 18.2l6.5-3.3"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="text-icon-default"
                    />
                  </svg>
                </div>
                <h3 className="mb-2 text-[15px] font-medium leading-tight text-text-primary">
                  {tEmpty('favorites?.title')}
                </h3>
                <p className="text-[13px] text-text-secondary">{tEmpty('favorites?.subtitle')}</p>
              </div>
            </div>
          ) : (
            <>
              {shouldVirtualizeCards && (
                <div style={{ height: topVirtualSpacerHeight }} aria-hidden="true" />
              )}
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
                {cardsToRender.map((item) => renderFavoriteCard(item))}
              </div>
              {shouldVirtualizeCards && (
                <div style={{ height: bottomVirtualSpacerHeight }} aria-hidden="true" />
              )}
            </>
          )}
        </div>
      </div>
      {removeToast && (
        <Toast
          title={removeToast.title}
          message={removeToast.message}
          variant={removeToast.variant ?? 'info'}
          onClose={() => setRemoveToast(null)}
        />
      )}
    </div>
  );
};

export default FavoritesPage;