import { useState, type ReactNode } from 'react';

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

const ICON_BY_KEY: Record<string, { src: string; alt: string }> = {
  globe: { src: GlobeIcon, alt: 'globe' },
  zap: { src: ZapIcon, alt: 'zap' },
  folder: { src: FolderOpenIcon, alt: 'folder' },
  users: { src: UsersIcon, alt: 'users' },
  wrench: { src: WrenchIcon, alt: 'wrench' },
  file: { src: FileIcon, alt: 'file' },
  shield: { src: ShieldIcon, alt: 'shield' },
};

const collectionItems: CollectionItem[] = (collectionItemsData as CollectionItemRecord[]).map(
  (item) => {
    const iconAsset = ICON_BY_KEY[item.iconKey] ?? ICON_BY_KEY.folder;

    return {
      id: item.id,
      type: item.type,
      icon: <img src={iconAsset.src} className="w-5 h-5" alt={iconAsset.alt} />,
      title: item.title,
      description: item.description,
      tags: item.tags,
      metadata: item.metadata,
      timeInfo: item.timeInfo,
    };
  }
);

export default function Collections() {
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
        return 'text-[var(--color-brand-teal)]';
      case 'project':
        return 'text-[var(--color-warning)]';
      case 'tool':
        return 'text-[var(--color-accent-purple)]';
      default:
        return 'text-[var(--color-text-secondary)]';
    }
  };

  return (
    <div className="w-full h-full min-h-0">
      <div className="h-full w-full min-h-0 flex flex-col overflow-hidden bg-bg-default font-sans pt-[32px] pl-[20px] pr-[32px] pb-[10px] border border-[var(--color-border-light)] rounded-[12px]">
        {/* Header */}
        <div className="flex items-center justify-between px-8 py-5">
          <div>
            <p className="text-sm text-[var(--color-text-secondary)] tracking-[-0.14px] mb-1.5">
              Your saved items
            </p>
            <h1 className="text-[28px] font-medium text-[var(--color-text-primary)] tracking-[-0.56px] leading-tight">
              Collections
            </h1>
          </div>
          <button className="flex items-center gap-2.5 rounded-lg border border-[#DFE7E8] bg-white px-5 py-2.5 text-[15px] font-medium text-[var(--color-text-primary)] hover:bg-gray-50 transition-colors">
            <img src={PlusIcon} className="w-4 h-4" alt="plus" />
            Add to Collection
          </button>
        </div>

        {/* Filter Tabs */}
        <div className="flex items-center gap-8 px-8">
          <button
            onClick={() => setActiveFilter('all')}
            className={`relative pb-4 text-[15px] font-medium transition-colors ${
              activeFilter === 'all'
                ? 'text-[var(--color-text-primary)]'
                : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
            }`}
          >
            All <span className="ml-1.5 text-[var(--color-text-secondary)]">{totalCount}</span>
            {activeFilter === 'all' && (
              <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[var(--color-brand-teal)]" />
            )}
          </button>
          <button
            onClick={() => setActiveFilter('agents')}
            className={`relative pb-4 text-[15px] font-medium transition-colors ${
              activeFilter === 'agents'
                ? 'text-[var(--color-text-primary)]'
                : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
            }`}
          >
            Agents <span className="ml-1.5 text-[var(--color-text-secondary)]">{agentCount}</span>
            {activeFilter === 'agents' && (
              <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[var(--color-brand-teal)]" />
            )}
          </button>
          <button
            onClick={() => setActiveFilter('projects')}
            className={`relative pb-4 text-[15px] font-medium transition-colors ${
              activeFilter === 'projects'
                ? 'text-[var(--color-text-primary)]'
                : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
            }`}
          >
            Projects{' '}
            <span className="ml-1.5 text-[var(--color-text-secondary)]">{projectCount}</span>
            {activeFilter === 'projects' && (
              <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[var(--color-brand-teal)]" />
            )}
          </button>
          <button
            onClick={() => setActiveFilter('tools')}
            className={`relative pb-4 text-[15px] font-medium transition-colors ${
              activeFilter === 'tools'
                ? 'text-[var(--color-text-primary)]'
                : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
            }`}
          >
            Tools <span className="ml-1.5 text-[var(--color-text-secondary)]">{toolCount}</span>
            {activeFilter === 'tools' && (
              <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[var(--color-brand-teal)]" />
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
                alt="search"
              />
              <input
                type="text"
                placeholder="Search collections..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-lg border border-[#DFE7E8] bg-white py-2.5 pl-11 pr-4 text-[15px] text-[var(--color-text-primary)] placeholder-[var(--color-text-secondary)] focus:border-[#46AFB8] focus:outline-none focus:ring-2 focus:ring-[#46AFB8]/20"
              />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setViewMode('grid')}
              className={`flex size-9 items-center justify-center rounded-lg border transition-colors ${
                viewMode === 'grid'
                  ? 'border-[var(--color-brand-teal)] bg-[color:var(--color-brand-teal)/0.05] text-[var(--color-brand-teal)]'
                  : 'border-[#DFE7E8] bg-white text-[var(--color-text-secondary)] hover:bg-gray-50'
              }`}
            >
              <img src={GridIcon} className="w-4 h-4" alt="grid" />
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={`flex size-9 items-center justify-center rounded-lg border transition-colors ${
                viewMode === 'list'
                  ? 'border-[var(--color-brand-teal)] bg-[color:var(--color-brand-teal)/0.05] text-[var(--color-brand-teal)]'
                  : 'border-[#DFE7E8] bg-white text-[var(--color-text-secondary)] hover:bg-gray-50'
              }`}
            >
              <img src={ListIcon} className="w-4 h-4" alt="list" />
            </button>
          </div>
        </div>

        {/* Grid View */}
        <div className="flex-1 overflow-auto px-8 py-6">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {filteredItems.map((item) => (
              <div
                key={item.id}
                className="group relative flex flex-col rounded-lg border border-[#DFE7E8] bg-white p-6 transition-all hover:[box-shadow:0_6px_18px_rgba(70,175,184,0.12)] cursor-pointer"
              >
                <img
                  src={threeDotsIcon}
                  alt="options"
                  className="absolute right-4 top-6 w-4 h-4 opacity-0 group-hover:opacity-100 transition-opacity"
                />
                {/* Header */}
                <div className="flex items-start justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <div className="flex size-11 items-center justify-center rounded-lg bg-gray-50">
                      {item.icon}
                    </div>
                    <div className="flex flex-col">
                      <h3 className="text-[16px] font-semibold text-[var(--color-text-primary)] tracking-[-0.16px] leading-tight mb-0.5">
                        {item.title}
                      </h3>
                      <span
                        className={`text-[14px] font-medium tracking-[-0.14px] ${getTypeColor(item.type)}`}
                      >
                        {item.type.charAt(0).toUpperCase() + item.type.slice(1)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Description */}
                <p className="text-[14px] text-[var(--color-text-secondary)] leading-relaxed mb-4 line-clamp-2">
                  {item.description}
                </p>

                {/* Tags */}
                {/* <div className="flex flex-wrap gap-2 mb-4">
                  {item.tags.map((tag, index) => (
                    <span
                      key={index}
                      className="rounded-md bg-gray-50 px-3 py-1.5 text-[13px] font-medium text-[var(--color-text-secondary)]"
                    >
                      {tag}
                    </span>
                  ))}
                </div> */}

                {/* Footer */}
                {/* <div className="flex items-center justify-between mt-auto border-t border-[#DFE7E8] pt-4 text-[14px]">
                  <span className="text-[var(--color-text-primary)] font-medium">
                    {item.metadata}
                  </span>
                  <span className="text-[var(--color-text-secondary)]">{item.timeInfo}</span>
                </div> */}
              </div>
            ))}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-[#DFE7E8] px-8 pt-[20px] pb-[10px]">
          <p className="text-[15px] text-[var(--color-text-secondary)] tracking-[-0.15px]">
            Showing {filteredItems.length} of {totalCount} items
          </p>
        </div>
      </div>
    </div>
  );
}
