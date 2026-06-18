import { useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import collectionItemsData from '../data/collections-items.json';
import FileIcon from '../icons/file.svg';
import FolderOpenIcon from '../icons/folderOpen.svg';
import GlobeIcon from '../icons/globe.svg';
import GridIcon from '../icons/grid.svg';
import threeDotsIcon from '../icons/group 2806.svg';
import ListIcon from '../icons/list.svg';
import PlusIcon from '../icons/plus.svg';
import SearchSvg from '../icons/search.svg';
import ShieldIcon from '../icons/shield.svg';
import UsersIcon from '../icons/users.svg';
import WrenchIcon from '../icons/wrench.svg';
import ZapIcon from '../icons/zap.svg';

type CollectionItemType = 'agent' | 'project' | 'tool';

interface CollectionItem {
  id: string;
  type: CollectionItemType;
  icon: ReactNode;
  title: string;
  description: string;
  tags: string[];
  metadata: string;
  timeInfo: string;
}

interface CollectionItemRecord {
  id: string;
  type: CollectionItemType;
  iconKey: string;
  title: string;
  description: string;
  tags: string[];
  metadata: string;
  timeInfo: string;
}

const ICON_SRC_BY_KEY: Record<string, string> = {
  globe: GlobeIcon,
  zap: ZapIcon,
  folder: FolderOpenIcon,
  users: UsersIcon,
  wrench: WrenchIcon,
  file: FileIcon,
  shield: ShieldIcon,
};

const ICON_ALT_KEY_BY_KEY: Record<string, string> = {
  globe: 'collections?.aria?.globeIcon',
  zap: 'collections?.aria?.zapIcon',
  folder: 'collections?.aria?.folderIcon',
  users: 'collections?.aria?.usersIcon',
  wrench: 'collections?.aria?.wrenchIcon',
  file: 'collections?.aria?.fileIcon',
  shield: 'collections?.aria?.shieldIcon',
};

export default function Collections() {
  const { t: tPages } = useTranslation('pages');
  const collectionItems: CollectionItem[] = useMemo(
    () =>
      (collectionItemsData as CollectionItemRecord[]).map((item) => {
        const iconKey = item.iconKey in ICON_SRC_BY_KEY ? item.iconKey : 'folder';
        const iconSrc = ICON_SRC_BY_KEY[iconKey];
        const altKey = ICON_ALT_KEY_BY_KEY[iconKey] ?? 'collections?.aria?.folderIcon';

        return {
          id: item.id,
          type: item.type,
          icon: <img src={iconSrc} className="w-5 h-5" alt={tPages(altKey)} />,
          title: item.title,
          description: item.description,
          tags: item.tags,
          metadata: item.metadata,
          timeInfo: item.timeInfo,
        };
      }),
    [tPages],
  );
  const [activeFilter, setActiveFilter] = useState<'all' | 'agents' | 'projects' | 'tools'>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [searchQuery, setSearchQuery] = useState('');

  const getFilteredItems = () => {
    const q = searchQuery.trim().toLowerCase();
    return collectionItems.filter((item) => {
      // filter by type
      if (activeFilter === 'agents' && item.type !== 'agent') return false;
      if (activeFilter === 'projects' && item.type !== 'project') return false;
      if (activeFilter === 'tools' && item.type !== 'tool') return false;

      // if no search query, include the item
      if (!q) return true;

      // match title, description, tags, or metadata
      const inTitle = item.title.toLowerCase().includes(q);
      const inDescription = item.description.toLowerCase().includes(q);
      const inTags = item.tags.some((t) => t.toLowerCase().includes(q));
      const inMetadata = item.metadata.toLowerCase().includes(q);

      return inTitle || inDescription || inTags || inMetadata;
    });
  };

  const filteredItems = getFilteredItems();
  const totalCount = collectionItems.length;
  const agentCount = collectionItems.filter((i) => i.type === 'agent').length;
  const projectCount = collectionItems.filter((i) => i.type === 'project').length;
  const toolCount = collectionItems.filter((i) => i.type === 'tool').length;

  const getTypeColor = (type: string) => {
    switch (type) {
      case 'agent':
        return 'text-primary';
      case 'project':
        return 'text-warning';
      case 'tool':
        return 'text-info';
      default:
        return 'text-text-secondary';
    }
  };

  return (
    <div className="w-full h-full min-h-0">
      <div className="h-full w-full min-h-0 flex flex-col overflow-hidden rounded-[12px] border border-border-light bg-bg-default pb-[10px] pl-[20px] pr-[32px] pt-[32px] font-sans">
        {/* Header */}
        <div className="flex items-center justify-between px-8 pt-5 pb-0">
          <header>
            <h1 className="text-[28px] font-normal text-text-primary">
              {tPages('collections?.title')}
            </h1>
            <p className="text-sm leading-5 text-text-secondary">
              {tPages('collections?.subtitle')}
            </p>
          </header>
          <button className="flex items-center gap-2.5 rounded-lg border border-border-default bg-bg-default px-5 py-2.5 text-[15px] font-medium text-text-primary transition-colors hover:bg-bg-muted">
            <img src={PlusIcon} className="w-4 h-4" alt={tPages('collections?.aria?.plusIcon')} />
            {tPages('collections?.addToCollection')}
          </button>
        </div>

        {/* Filter Tabs */}
        <div className="flex items-center gap-8 px-8">
          <button
            onClick={() => setActiveFilter('all')}
            className={`relative pb-4 text-[15px] font-medium transition-colors ${
              activeFilter === 'all'
                ? 'text-text-primary'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            {tPages('collections?.filters?.all')} <span className="ml-1.5 text-text-secondary">{totalCount}</span>
            {activeFilter === 'all' && (
              <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary" />
            )}
          </button>
          <button
            onClick={() => setActiveFilter('agents')}
            className={`relative pb-4 text-[15px] font-medium transition-colors ${
              activeFilter === 'agents'
                ? 'text-text-primary'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            {tPages('collections?.filters?.agents')} <span className="ml-1.5 text-text-secondary">{agentCount}</span>
            {activeFilter === 'agents' && (
              <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary" />
            )}
          </button>
          <button
            onClick={() => setActiveFilter('projects')}
            className={`relative pb-4 text-[15px] font-medium transition-colors ${
              activeFilter === 'projects'
                ? 'text-text-primary'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            {tPages('collections?.filters?.projects')} <span className="ml-1.5 text-text-secondary">{projectCount}</span>
            {activeFilter === 'projects' && (
              <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary" />
            )}
          </button>
          <button
            onClick={() => setActiveFilter('tools')}
            className={`relative pb-4 text-[15px] font-medium transition-colors ${
              activeFilter === 'tools'
                ? 'text-text-primary'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            {tPages('collections?.filters?.tools')} <span className="ml-1.5 text-text-secondary">{toolCount}</span>
            {activeFilter === 'tools' && (
              <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary" />
            )}
          </button>
        </div>

        {/* Search and View Controls */}
        <div className="flex items-center justify-between px-8 py-5">
          <div className="flex items-center gap-3 flex-1 max-w-lg">
            <div className="relative flex-1">
              <img
                src={SearchSvg}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4"
                alt={tPages('collections?.aria?.searchIcon')}
              />
              <input
                type="text"
                placeholder={tPages('collections?.searchPlaceholder')}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-lg border border-border-default bg-bg-default py-2.5 pl-11 pr-4 text-[15px] text-text-primary placeholder-text-secondary focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setViewMode('grid')}
              className={`flex size-9 items-center justify-center rounded-lg border transition-colors ${
                viewMode === 'grid'
                  ? 'border-primary bg-primary/5 text-primary'
                  : 'border-border-default bg-bg-default text-text-secondary hover:bg-bg-muted'
              }`}
            >
              <img src={GridIcon} className="w-4 h-4" alt={tPages('collections?.aria?.gridView')} />
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={`flex size-9 items-center justify-center rounded-lg border transition-colors ${
                viewMode === 'list'
                  ? 'border-primary bg-primary/5 text-primary'
                  : 'border-border-default bg-bg-default text-text-secondary hover:bg-bg-muted'
              }`}
            >
              <img src={ListIcon} className="w-4 h-4" alt={tPages('collections?.aria?.listView')} />
            </button>
          </div>
        </div>

        {/* Grid View */}
        <div className="flex-1 overflow-auto px-8 py-6">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {filteredItems.map((item) => (
              <div
                key={item.id}
                className="group relative flex cursor-pointer flex-col rounded-lg border border-border-default bg-bg-default p-6 shadow-sm transition-all hover:shadow-card"
              >
                <img
                  src={threeDotsIcon}
                  alt={tPages('collections?.aria?.options')}
                  className="absolute right-4 top-6 w-4 h-4 opacity-0 group-hover:opacity-100 transition-opacity"
                />
                {/* Header */}
                <div className="flex items-start justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <div className="flex size-11 items-center justify-center rounded-lg bg-bg-muted">
                      {item.icon}
                    </div>
                    <div className="flex flex-col">
                      <h3 className="mb-0.5 text-[16px] font-medium leading-tight tracking-[-0.16px] text-text-primary">
                        {item.title}
                      </h3>
                      <span
                        className={`text-[14px] font-medium tracking-[-0.14px] ${getTypeColor(item.type)}`}
                      >
                        {tPages(`collections?.typeLabels?.${item.type}`)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Description */}
                <p className="mb-4 line-clamp-2 text-[14px] leading-relaxed text-text-secondary">
                  {item.description}
                </p>

                {/* Tags */}
                {/* <div className="flex flex-wrap gap-2 mb-4">
                  {item.tags.map((tag, index) => (
                    <span
                      key={index}
                      className="rounded-md bg-bg-muted px-3 py-1.5 text-[13px] font-medium text-text-secondary"
                    >
                      {tag}
                    </span>
                  ))}
                </div> */}

                {/* Footer */}
                {/* <div className="mt-auto flex items-center justify-between border-t border-border-default pt-4 text-[14px]">
                  <span className="font-medium text-text-primary">
                    {item.metadata}
                  </span>
                  <span className="text-text-secondary">{item.timeInfo}</span>
                </div> */}
              </div>
            ))}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-border-default px-8 pb-[10px] pt-[20px]">
          <p className="text-[15px] tracking-[-0.15px] text-text-secondary">
            {tPages('collections?.showingCount', { shown: filteredItems.length, total: totalCount })}
          </p>
        </div>
      </div>
    </div>
  );
}