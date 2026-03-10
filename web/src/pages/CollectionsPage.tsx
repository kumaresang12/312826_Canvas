import { useState } from 'react';
import {
  //   LuBarChart3,
  LuBookOpen,
  LuFolderOpen,
  LuGlobe,
  //   LuGrid3x3,
  LuList,
  //   LuMoreVertical,
  LuPlus,
  LuSearch,
  LuShield,
  LuUsers,
  LuWrench,
  LuZap,
} from 'react-icons/lu';

interface CollectionItem {
  id: string;
  type: 'agent' | 'project' | 'content';
  icon: React.ReactNode;
  title: string;
  description: string;
  tags: string[];
  metadata: string;
  timeInfo: string;
}

const collectionItems: CollectionItem[] = [
  {
    id: '1',
    type: 'agent',
    icon: <LuGlobe className="text-[#46AFB8]" size={20} />,
    title: 'Strategy Co-Pilot',
    description:
      'AI agent that assists with strategic planning, competitive analysis, and market research.',
    tags: ['Strategy', 'AI'],
    metadata: 'Used 24 times',
    timeInfo: '2 days ago',
  },
  {
    id: '2',
    type: 'project',
    icon: <LuFolderOpen className="text-[#F59E0B]" size={20} />,
    title: 'Cloud Transformation',
    description: 'Enterprise cloud migration initiative for legacy systems modernization.',
    tags: ['Cloud', 'Infrastructure'],
    metadata: 'Phase 3 of 5',
    timeInfo: '1 week ago',
  },
  //   {
  //     id: '3',
  //     type: 'content',
  //     icon: <LuBarChart3 className="text-[#8B5CF6]" size={20} />,
  //     title: 'Q4 Market Analysis Report',
  //     description: 'Comprehensive analysis of market trends and competitor movements.',
  //     tags: ['Report', 'Analytics'],
  //     metadata: '12 pages',
  //     timeInfo: '3 days ago',
  //   },
  {
    id: '4',
    type: 'agent',
    icon: <LuZap className="text-[#46AFB8]" size={20} />,
    title: 'Data Pipeline Agent',
    description: 'Automates ETL workflows and data quality checks across environments.',
    tags: ['Data', 'Automation'],
    metadata: 'Used 18 times',
    timeInfo: '5 days ago',
  },
  {
    id: '5',
    type: 'project',
    icon: <LuUsers className="text-[#F59E0B]" size={20} />,
    title: 'Workforce Transformation',
    description: 'Org-wide talent strategy and digital skills development program.',
    tags: ['HR', 'Transformation'],
    metadata: '8 team members',
    timeInfo: '1 day ago',
  },
  {
    id: '6',
    type: 'content',
    icon: <LuBookOpen className="text-[#8B5CF6]" size={20} />,
    title: 'Best Practices: API Design',
    description: 'Curated guide on RESTful API design patterns and standards.',
    tags: ['Guide', 'Engineering'],
    metadata: '5 min read',
    timeInfo: '2 weeks ago',
  },
  {
    id: '7',
    type: 'agent',
    icon: <LuShield className="text-[#46AFB8]" size={20} />,
    title: 'Compliance Guardian',
    description: 'Monitors regulatory changes and flags compliance risks across projects.',
    tags: ['Compliance', 'Risk'],
    metadata: 'Used 11 times',
    timeInfo: '4 days ago',
  },
  {
    id: '8',
    type: 'project',
    icon: <LuWrench className="text-[#F59E0B]" size={20} />,
    title: 'Technology Reinvention',
    description: 'Full-stack modernization of core platform services.',
    tags: ['Innovation', 'Platform'],
    metadata: 'Phase 2 of 4',
    timeInfo: '6 days ago',
  },
];

export default function Collections() {
  const [activeFilter, setActiveFilter] = useState<'all' | 'agents' | 'projects' | 'content'>(
    'all'
  );
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [searchQuery, setSearchQuery] = useState('');

  const getFilteredItems = () => {
    if (activeFilter === 'all') return collectionItems;
    return collectionItems.filter((item) => {
      if (activeFilter === 'agents') return item.type === 'agent';
      if (activeFilter === 'projects') return item.type === 'project';
      if (activeFilter === 'content') return item.type === 'content';
      return true;
    });
  };

  const filteredItems = getFilteredItems();
  const totalCount = collectionItems.length;
  const agentCount = collectionItems.filter((i) => i.type === 'agent').length;
  const projectCount = collectionItems.filter((i) => i.type === 'project').length;
  const contentCount = collectionItems.filter((i) => i.type === 'content').length;

  const getTypeColor = (type: string) => {
    switch (type) {
      case 'agent':
        return 'text-[#46AFB8]';
      case 'project':
        return 'text-[#F59E0B]';
      case 'content':
        return 'text-[#8B5CF6]';
      default:
        return 'text-[#74777A]';
    }
  };

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-8 py-5">
        <div>
          <p className="text-sm text-[#74777A] tracking-[-0.14px] mb-1.5">Your saved items</p>
          <h1 className="text-[28px] font-medium text-[#1D163D] tracking-[-0.56px] leading-tight">
            Collections
          </h1>
        </div>
        <button className="flex items-center gap-2.5 rounded-lg border border-[#DFE7E8] bg-white px-5 py-2.5 text-[15px] font-medium text-[#1D163D] hover:bg-gray-50 transition-colors">
          <LuPlus size={18} className="text-[#74777A]" />
          Add to Collection
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-8 px-8">
        <button
          onClick={() => setActiveFilter('all')}
          className={`relative pb-4 text-[15px] font-medium transition-colors ${
            activeFilter === 'all' ? 'text-[#1D163D]' : 'text-[#74777A] hover:text-[#1D163D]'
          }`}
        >
          All <span className="ml-1.5 text-[#74777A]">{totalCount}</span>
          {activeFilter === 'all' && (
            <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#46AFB8]" />
          )}
        </button>
        <button
          onClick={() => setActiveFilter('agents')}
          className={`relative pb-4 text-[15px] font-medium transition-colors ${
            activeFilter === 'agents' ? 'text-[#1D163D]' : 'text-[#74777A] hover:text-[#1D163D]'
          }`}
        >
          Agents <span className="ml-1.5 text-[#74777A]">{agentCount}</span>
          {activeFilter === 'agents' && (
            <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#46AFB8]" />
          )}
        </button>
        <button
          onClick={() => setActiveFilter('projects')}
          className={`relative pb-4 text-[15px] font-medium transition-colors ${
            activeFilter === 'projects' ? 'text-[#1D163D]' : 'text-[#74777A] hover:text-[#1D163D]'
          }`}
        >
          Projects <span className="ml-1.5 text-[#74777A]">{projectCount}</span>
          {activeFilter === 'projects' && (
            <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#46AFB8]" />
          )}
        </button>
        <button
          onClick={() => setActiveFilter('content')}
          className={`relative pb-4 text-[15px] font-medium transition-colors ${
            activeFilter === 'content' ? 'text-[#1D163D]' : 'text-[#74777A] hover:text-[#1D163D]'
          }`}
        >
          Content <span className="ml-1.5 text-[#74777A]">{contentCount}</span>
          {activeFilter === 'content' && (
            <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#46AFB8]" />
          )}
        </button>
      </div>

      {/* Search and View Controls */}
      <div className="flex items-center justify-between px-8 py-5">
        <div className="flex items-center gap-3 flex-1 max-w-lg">
          <div className="relative flex-1">
            <LuSearch
              size={18}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#74777A]"
            />
            <input
              type="text"
              placeholder="Search collections..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-lg border border-[#DFE7E8] bg-white py-2.5 pl-11 pr-4 text-[15px] text-[#1D163D] placeholder-[#74777A] focus:border-[#46AFB8] focus:outline-none focus:ring-2 focus:ring-[#46AFB8]/20"
            />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setViewMode('grid')}
            className={`flex size-9 items-center justify-center rounded-lg border transition-colors ${
              viewMode === 'grid'
                ? 'border-[#46AFB8] bg-[#46AFB8]/5 text-[#46AFB8]'
                : 'border-[#DFE7E8] bg-white text-[#74777A] hover:bg-gray-50'
            }`}
          >
            {/* <LuGrid3x3 size={18} /> */}
          </button>
          <button
            onClick={() => setViewMode('list')}
            className={`flex size-9 items-center justify-center rounded-lg border transition-colors ${
              viewMode === 'list'
                ? 'border-[#46AFB8] bg-[#46AFB8]/5 text-[#46AFB8]'
                : 'border-[#DFE7E8] bg-white text-[#74777A] hover:bg-gray-50'
            }`}
          >
            <LuList size={18} />
          </button>
        </div>
      </div>

      {/* Grid View */}
      <div className="flex-1 overflow-auto px-8 py-6">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {filteredItems.map((item) => (
            <div
              key={item.id}
              className="group flex flex-col rounded-lg border border-[#DFE7E8] bg-white p-6 transition-all hover:border-[#46AFB8]/30 hover:shadow-sm cursor-pointer"
            >
              {/* Header */}
              <div className="flex items-start justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="flex size-11 items-center justify-center rounded-lg bg-gray-50">
                    {item.icon}
                  </div>
                  <div className="flex flex-col">
                    <h3 className="text-[16px] font-semibold text-[#1D163D] tracking-[-0.16px] leading-tight mb-0.5">
                      {item.title}
                    </h3>
                    <span
                      className={`text-[14px] font-medium tracking-[-0.14px] ${getTypeColor(item.type)}`}
                    >
                      {item.type.charAt(0).toUpperCase() + item.type.slice(1)}
                    </span>
                  </div>
                </div>
                <button className="opacity-0 group-hover:opacity-100 transition-opacity">
                  {/* <LuMoreVertical size={18} className="text-[#74777A]" /> */}
                </button>
              </div>

              {/* Description */}
              <p className="text-[14px] text-[#74777A] leading-relaxed mb-4 line-clamp-2">
                {item.description}
              </p>

              {/* Tags */}
              <div className="flex flex-wrap gap-2 mb-4">
                {item.tags.map((tag, index) => (
                  <span
                    key={index}
                    className="rounded-md bg-gray-50 px-3 py-1.5 text-[13px] font-medium text-[#74777A]"
                  >
                    {tag}
                  </span>
                ))}
              </div>

              {/* Footer */}
              <div className="flex items-center justify-between mt-auto border-t border-[#DFE7E8] pt-4 text-[14px]">
                <span className="text-[#1D163D] font-medium">{item.metadata}</span>
                <span className="text-[#74777A]">{item.timeInfo}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between border-t border-[#DFE7E8] px-8 py-5">
        <p className="text-[15px] text-[#74777A] tracking-[-0.15px]">
          Showing {filteredItems.length} of {totalCount} items
        </p>
      </div>
    </div>
  );
}
