import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

import { listAgents, deleteAgent, type AgentStatusResponse } from '../api/agent-api';
import TransparentSection from '../components/TransparentSection';
import noActivityLogIcon from '../icons/No_activity_log.svg';
import SearchSvg from '../icons/search.svg';
import agentIcon from '../icons/bot.svg';
import DotsVerticalIcon from '../icons/dots-vertical.svg';
import { ROUTE_PATHS } from '../router/paths';
import { img } from '../utils/assets';

type StatusFilter = 'all' | 'ready' | 'published' | 'failed';

function formatDate(dateString: string): string {
  try {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  } catch {
    return '';
  }
}

function formatTabCount(count: number): string {
  return count === 0 ? '0' : String(count).padStart(2, '0');
}

function StatusBadge({ status }: { status: string }) {
  const { t: tPages } = useTranslation('pages');
  const map: Record<string, { labelKey: string; className: string }> = {
    PREPARED:  { labelKey: 'agents?.status?.ready', className: 'bg-green-100 text-green-700' },
    PUBLISHED: { labelKey: 'agents?.status?.published', className: 'bg-blue-100 text-blue-700' },
    FAILED:    { labelKey: 'agents?.status?.failed', className: 'bg-red-100 text-red-700' },
    CREATING:  { labelKey: 'agents?.status?.building', className: 'bg-yellow-100 text-yellow-700' },
    PREPARING: { labelKey: 'agents?.status?.building', className: 'bg-yellow-100 text-yellow-700' },
    UPDATING:  { labelKey: 'agents?.status?.updating', className: 'bg-yellow-100 text-yellow-700' },
  };
  const config = map[status];
  const label = config ? tPages(config.labelKey) : status;
  const className = config?.className ?? 'bg-gray-100 text-gray-600';
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${className}`}>
      {label}
    </span>
  );
}

export default function AgentsPage() {
  const { t: tPages } = useTranslation('pages');
  const navigate = useNavigate();
  const failedToLoadMsg = tPages('agents?.failedToLoad');
  const [agents, setAgents] = useState<AgentStatusResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<StatusFilter>('all');
  const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const dropdownRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    const fetchAgents = async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await listAgents();
        setAgents(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : failedToLoadMsg);
      } finally {
        setLoading(false);
      }
    };
    void fetchAgents();
  }, [failedToLoadMsg]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (!openDropdownId) return;
      const el = dropdownRefs.current[openDropdownId];
      if (el && !el.contains(event.target as Node)) setOpenDropdownId(null);
    };
    if (openDropdownId) document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [openDropdownId]);

  const getFiltered = () => {
    let result = [...agents];
    if (activeFilter === 'ready') result = result.filter((a) => a.status === 'PREPARED');
    else if (activeFilter === 'published') result = result.filter((a) => a.status === 'PUBLISHED');
    else if (activeFilter === 'failed') result = result.filter((a) => a.status === 'FAILED');

    const q = searchQuery.trim().toLowerCase();
    if (q) {
      result = result.filter(
        (a) =>
          a.name.toLowerCase().includes(q) ||
          (a.description ?? '').toLowerCase().includes(q) ||
          (a.model ?? '').toLowerCase().includes(q),
      );
    }
    return result;
  };

  const filteredAgents = getFiltered();
  const readyCount = agents.filter((a) => a.status === 'PREPARED').length;
  const publishedCount = agents.filter((a) => a.status === 'PUBLISHED').length;
  const failedCount = agents.filter((a) => a.status === 'FAILED').length;

  const handleDelete = async (agentId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    setDeletingId(agentId);
    try {
      await deleteAgent(agentId);
      setAgents((prev) => prev.filter((a) => a.agent_id !== agentId));
    } catch (err) {
      console.error('Failed to delete agent:', err);
    } finally {
      setDeletingId(null);
      setOpenDropdownId(null);
    }
  };

  const handleCardClick = (agentId: string) => {
    navigate(`${ROUTE_PATHS.HOME}/agents/${agentId}`);
  };

  return (
    <TransparentSection>
      {/* Header */}
      <div className="flex items-center justify-between px-8 pt-5 pb-0">
        <header>
          <h1 className="text-[28px] font-normal text-text-primary">{tPages('agents?.title')}</h1>
          <p className="text-sm leading-5 text-text-secondary">
            {tPages('agents?.subtitle')}
          </p>
        </header>
        <button
          className="px-5 py-2.5 rounded-xl inline-flex justify-start items-center gap-2 transition-opacity hover:opacity-90"
          style={{ background: 'var(--gradient-reinvent)' }}
          onClick={() => navigate(ROUTE_PATHS.STRATEGY, { state: { openAgentCreation: true } })}
        >
          <img src={agentIcon} className="w-4 h-4 brightness-0 invert" alt={tPages('agents?.aria?.agentIcon')} />
          <span className="text-white text-sm font-medium font-['Inter'] leading-5">
            {tPages('agents?.createAgent')}
          </span>
        </button>
      </div>

      {/* Search */}
      <div className="flex items-center px-8 py-5">
        <div className="relative flex-1">
          <img
            src={SearchSvg}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4"
            alt={tPages('agents?.aria?.searchIcon')}
          />
          <input
            type="text"
            placeholder={tPages('agents?.searchPlaceholder')}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-lg border border-border-default bg-bg-default py-2.5 pl-11 pr-4 text-[15px] text-text-primary placeholder-text-secondary focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-8 px-8">
        {(
          [
            { id: 'all' as StatusFilter, labelKey: 'agents?.filters?.all', count: agents.length },
            { id: 'ready' as StatusFilter, labelKey: 'agents?.filters?.ready', count: readyCount },
            { id: 'published' as StatusFilter, labelKey: 'agents?.filters?.published', count: publishedCount },
            { id: 'failed' as StatusFilter, labelKey: 'agents?.filters?.failed', count: failedCount },
          ] as { id: StatusFilter; labelKey: string; count: number }[]
        ).map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveFilter(tab.id)}
            className={`relative pb-4 text-[15px] font-medium transition-colors ${
              activeFilter === tab.id
                ? 'text-text-primary'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            {tPages(tab.labelKey)}{' '}
            <span className="ml-1.5 inline-flex items-center justify-center px-2 py-0.5 bg-bg-muted rounded-full">
              <span className="text-center text-text-secondary text-xs font-medium leading-4">
                {formatTabCount(tab.count)}
              </span>
            </span>
            {activeFilter === tab.id && (
              <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary" />
            )}
          </button>
        ))}
      </div>

      {/* Agent Cards */}
      <div className="flex-1 overflow-auto px-8 py-6">
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <p className="text-text-secondary">{tPages('agents?.loading')}</p>
          </div>
        ) : error ? (
          <div className="flex items-center justify-center py-12">
            <p className="text-red-500">{tPages('agents?.errorPrefix')} {error}</p>
          </div>
        ) : filteredAgents.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <img src={noActivityLogIcon} alt={tPages('agents?.aria?.noAgents')} width={80} height={80} className="mb-6 mx-auto" />
            <p className="text-[15px] font-semibold text-text-primary">
              {searchQuery.trim() ? tPages('agents?.empty?.noResultsFound') : tPages('agents?.empty?.noAgentsYet')}
            </p>
            <p className="mt-1 text-sm text-text-secondary">
              {searchQuery.trim()
                ? tPages('agents?.empty?.noSearchMatch', { query: searchQuery.trim() })
                : tPages('agents?.empty?.createFirst')}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredAgents.map((agent) => (
              <div
                key={agent.agent_id}
                onClick={() => handleCardClick(agent.agent_id)}
                className="group relative flex w-full cursor-pointer flex-col rounded-lg border border-border-default bg-bg-default p-6 shadow-sm transition-all hover:border-transparent hover:shadow-card hover:[background:linear-gradient(var(--color-bg-default),var(--color-bg-default))_padding-box,linear-gradient(90deg,#46AFB8,#E5B659)_border-box]"
              >
                {/* Dropdown menu */}
                <div className="absolute right-4 top-4">
                  <div
                    className="relative"
                    ref={(el) => (dropdownRefs.current[agent.agent_id] = el)}
                  >
                    <button
                      type="button"
                      className="flex size-8 items-center justify-center rounded text-text-secondary hover:bg-bg-muted hover:text-text-primary transition-colors"
                      aria-label={tPages('agents?.aria?.moreOptions')}
                      onClick={(e) => {
                        e.stopPropagation();
                        e.preventDefault();
                        setOpenDropdownId(
                          openDropdownId === agent.agent_id ? null : agent.agent_id,
                        );
                      }}
                    >
                      <img src={DotsVerticalIcon} className="w-4 h-4" alt={tPages('agents?.aria?.moreOptions')} />
                    </button>
                    {openDropdownId === agent.agent_id && (
                      <div
                        className="absolute right-0 top-9 w-28 rounded bg-bg-white shadow-[0px_4px_10px_0px_rgba(0,0,0,0.09)] outline outline-1 outline-offset-[-1px] outline-border-default"
                        style={{ zIndex: 'var(--z-dropdown)' }}
                      >
                        <div className="flex flex-col gap-0.5 p-1.5">
                          <button
                            type="button"
                            className="h-7 w-full rounded px-2 py-1.5 text-left text-xs font-normal leading-4 text-text-primary transition-colors hover:bg-bg-muted"
                            onClick={(e) => {
                              e.stopPropagation();
                              setOpenDropdownId(null);
                              navigate(`${ROUTE_PATHS.HOME}/agents/${agent.agent_id}`);
                            }}
                          >
                            {tPages('agents?.open')}
                          </button>
                          <button
                            type="button"
                            className="h-7 w-full rounded px-2 py-1.5 text-left text-xs font-normal leading-4 text-red-500 transition-colors hover:bg-bg-muted"
                            disabled={deletingId === agent.agent_id}
                            onClick={(e) => void handleDelete(agent.agent_id, e)}
                          >
                            {deletingId === agent.agent_id ? tPages('agents?.deleting') : tPages('agents?.delete')}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Agent icon + status */}
                <div className="mb-4 flex items-center gap-3">
                  <div className="flex size-11 items-center justify-center rounded-lg bg-bg-muted text-2xl">
                    {agent.icon && agent.icon.includes('/images/') ? (
                      <img src={img(agent.icon.split('/images/').pop()!)} alt="" className="w-6 h-6 object-contain" />
                    ) : agent.icon ? (
                      <span>{agent.icon}</span>
                    ) : (
                      <span>🤖</span>
                    )}
                  </div>
                  <StatusBadge status={agent.status} />
                </div>

                {/* Name */}
                <h3 className="mb-1 text-[16px] font-medium leading-tight tracking-[-0.16px] text-text-primary pr-6">
                  {agent.name}
                </h3>

                {/* Model */}
                {agent.model && (
                  <p className="mb-2 text-xs text-text-secondary font-mono">{agent.model}</p>
                )}

                {/* Description */}
                <p className="mb-4 line-clamp-2 text-[14px] leading-relaxed text-text-secondary">
                  {agent.description ?? tPages('agents?.noDescription')}
                </p>

                {/* Footer */}
                <div className="mt-auto flex items-center justify-between">
                  <span className="text-xs text-text-secondary">
                    {formatDate(agent.created_at)}
                  </span>
                  <span className="text-xs font-medium text-primary opacity-0 group-hover:opacity-100 transition-opacity">
                    {tPages('agents?.openArrow')}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </TransparentSection>
  );
}
