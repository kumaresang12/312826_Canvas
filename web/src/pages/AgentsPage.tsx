import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import {
  listAgents,
  deleteAgent,
  suspendAgent,
  reinstateAgent,
  decommissionAgent,
  rotateAgentCredential,
  type AgentStatusResponse,
} from '../api/agent-api';
import { useAuth } from '../auth/hooks/useAuth';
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
  const map: Record<string, { label: string; className: string }> = {
    PREPARED:  { label: 'Ready',     className: 'bg-green-100 text-green-700' },
    PUBLISHED: { label: 'Published', className: 'bg-blue-100 text-blue-700' },
    FAILED:    { label: 'Failed',    className: 'bg-red-100 text-red-700' },
    CREATING:  { label: 'Building',  className: 'bg-yellow-100 text-yellow-700' },
    PREPARING: { label: 'Building',  className: 'bg-yellow-100 text-yellow-700' },
    UPDATING:  { label: 'Updating',  className: 'bg-yellow-100 text-yellow-700' },
  };
  const config = map[status] ?? { label: status, className: 'bg-gray-100 text-gray-600' };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${config.className}`}>
      {config.label}
    </span>
  );
}

function LifecycleBadge({ status }: { status?: string }) {
  if (!status || status === 'active') return null;
  const map: Record<string, { label: string; className: string }> = {
    suspended: { label: 'Suspended', className: 'bg-amber-100 text-amber-700' },
    decommissioned: { label: 'Decommissioned', className: 'bg-gray-200 text-gray-700' },
  };
  const config = map[status] ?? { label: status, className: 'bg-gray-100 text-gray-600' };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${config.className}`}>
      {config.label}
    </span>
  );
}

export const AGENT_MANAGE_ROLES = ['admin', 'agent_admin', 'agent-admin', 'platform-admin'];

export function canManageAgents(roles?: string[]): boolean {
  if (!roles?.length) return false;
  return roles.some(
    (role) =>
      AGENT_MANAGE_ROLES.includes(role) || role.toLowerCase().includes('admin'),
  );
}

export default function AgentsPage() {
  const navigate = useNavigate();
  const { userInfo } = useAuth();
  const canManage = canManageAgents(userInfo?.roles);
  const [agents, setAgents] = useState<AgentStatusResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<StatusFilter>('all');
  const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [actioningId, setActioningId] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const dropdownRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    const fetchAgents = async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await listAgents();
        setAgents(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load agents');
      } finally {
        setLoading(false);
      }
    };
    void fetchAgents();
  }, []);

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

  const handleLifecycleAction = async (
    agentId: string,
    action: 'suspend' | 'reinstate' | 'decommission',
    e: React.MouseEvent,
  ) => {
    e.stopPropagation();
    e.preventDefault();
    if (action === 'decommission' && !window.confirm('Decommission this agent? This is permanent and revokes all credentials.')) {
      return;
    }
    setActioningId(agentId);
    setActionNotice(null);
    try {
      const updated = await (action === 'suspend'
        ? suspendAgent(agentId)
        : action === 'reinstate'
          ? reinstateAgent(agentId)
          : decommissionAgent(agentId));
      setAgents((prev) =>
        prev.map((a) =>
          a.agent_id === agentId
            ? { ...a, lifecycle_status: updated.lifecycle_status ?? a.lifecycle_status, status: updated.status ?? a.status }
            : a,
        ),
      );
    } catch (err) {
      setActionNotice(err instanceof Error ? err.message : `Failed to ${action} agent`);
    } finally {
      setActioningId(null);
      setOpenDropdownId(null);
    }
  };

  const handleRotateCredential = async (agentId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    setActioningId(agentId);
    setActionNotice(null);
    try {
      const cred = await rotateAgentCredential(agentId);
      setActionNotice(
        cred.raw_key
          ? `New credential issued — copy it now, it won't be shown again: ${cred.raw_key}`
          : 'Credential rotated.',
      );
    } catch (err) {
      setActionNotice(err instanceof Error ? err.message : 'Failed to rotate credential');
    } finally {
      setActioningId(null);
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
          <h1 className="text-[28px] font-normal text-text-primary">Agents</h1>
          <p className="text-sm leading-5 text-text-secondary">
            Manage and test your deployed AI agents
          </p>
        </header>
        <button
          className="px-5 py-2.5 rounded-xl inline-flex justify-start items-center gap-2 transition-opacity hover:opacity-90"
          style={{ background: 'var(--gradient-reinvent)' }}
          onClick={() => navigate(ROUTE_PATHS.STRATEGY, { state: { openAgentCreation: true } })}
        >
          <img src={agentIcon} className="w-4 h-4 brightness-0 invert" alt="agent" />
          <span className="text-white text-sm font-medium font-['Inter'] leading-5">
            Create Agent
          </span>
        </button>
      </div>

      {/* Search */}
      <div className="flex items-center px-8 py-5">
        <div className="relative flex-1">
          <img
            src={SearchSvg}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4"
            alt="search"
          />
          <input
            type="text"
            placeholder="Search agents..."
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
            { id: 'all' as StatusFilter, label: 'All', count: agents.length },
            { id: 'ready' as StatusFilter, label: 'Ready', count: readyCount },
            { id: 'published' as StatusFilter, label: 'Published', count: publishedCount },
            { id: 'failed' as StatusFilter, label: 'Failed', count: failedCount },
          ] as { id: StatusFilter; label: string; count: number }[]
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
            {tab.label}{' '}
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

      {/* Action notice (credential rotation / lifecycle errors) */}
      {actionNotice && (
        <div className="mx-8 mb-2 flex items-start justify-between gap-3 rounded-lg border border-border-default bg-bg-muted px-4 py-3">
          <p className="text-xs text-text-primary break-all font-mono">{actionNotice}</p>
          <button
            type="button"
            className="flex-shrink-0 text-xs font-medium text-text-secondary hover:text-text-primary"
            onClick={() => setActionNotice(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Agent Cards */}
      <div className="flex-1 overflow-auto px-8 py-6">
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <p className="text-text-secondary">Loading agents...</p>
          </div>
        ) : error ? (
          <div className="flex items-center justify-center py-12">
            <p className="text-red-500">Error: {error}</p>
          </div>
        ) : filteredAgents.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <img src={noActivityLogIcon} alt="No agents" width={80} height={80} className="mb-6 mx-auto" />
            <p className="text-[15px] font-semibold text-text-primary">
              {searchQuery.trim() ? 'No results found' : 'No agents yet'}
            </p>
            <p className="mt-1 text-sm text-text-secondary">
              {searchQuery.trim()
                ? `No agents match "${searchQuery.trim()}"`
                : 'Create your first agent to get started'}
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
                      aria-label="More options"
                      onClick={(e) => {
                        e.stopPropagation();
                        e.preventDefault();
                        setOpenDropdownId(
                          openDropdownId === agent.agent_id ? null : agent.agent_id,
                        );
                      }}
                    >
                      <img src={DotsVerticalIcon} className="w-4 h-4" alt="More options" />
                    </button>
                    {openDropdownId === agent.agent_id && (
                      <div
                        className="absolute right-0 top-9 w-44 rounded bg-bg-white shadow-[0px_4px_10px_0px_rgba(0,0,0,0.09)] outline outline-1 outline-offset-[-1px] outline-border-default"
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
                            Open
                          </button>
                          {canManage && agent.lifecycle_status !== 'decommissioned' && (
                            <>
                              {agent.lifecycle_status === 'suspended' ? (
                                <button
                                  type="button"
                                  className="h-7 w-full rounded px-2 py-1.5 text-left text-xs font-normal leading-4 text-text-primary transition-colors hover:bg-bg-muted disabled:opacity-50"
                                  disabled={actioningId === agent.agent_id}
                                  onClick={(e) => void handleLifecycleAction(agent.agent_id, 'reinstate', e)}
                                >
                                  Reinstate
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  className="h-7 w-full rounded px-2 py-1.5 text-left text-xs font-normal leading-4 text-text-primary transition-colors hover:bg-bg-muted disabled:opacity-50"
                                  disabled={actioningId === agent.agent_id}
                                  onClick={(e) => void handleLifecycleAction(agent.agent_id, 'suspend', e)}
                                >
                                  Suspend
                                </button>
                              )}
                              <button
                                type="button"
                                className="h-7 w-full rounded px-2 py-1.5 text-left text-xs font-normal leading-4 text-text-primary transition-colors hover:bg-bg-muted disabled:opacity-50"
                                disabled={actioningId === agent.agent_id}
                                onClick={(e) => void handleRotateCredential(agent.agent_id, e)}
                              >
                                Rotate credential
                              </button>
                              <button
                                type="button"
                                className="h-7 w-full rounded px-2 py-1.5 text-left text-xs font-normal leading-4 text-red-500 transition-colors hover:bg-bg-muted disabled:opacity-50"
                                disabled={actioningId === agent.agent_id}
                                onClick={(e) => void handleLifecycleAction(agent.agent_id, 'decommission', e)}
                              >
                                Decommission
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            className="h-7 w-full rounded px-2 py-1.5 text-left text-xs font-normal leading-4 text-red-500 transition-colors hover:bg-bg-muted"
                            disabled={deletingId === agent.agent_id}
                            onClick={(e) => void handleDelete(agent.agent_id, e)}
                          >
                            {deletingId === agent.agent_id ? 'Deleting...' : 'Delete'}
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
                  <LifecycleBadge status={agent.lifecycle_status} />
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
                  {agent.description ?? 'No description provided.'}
                </p>

                {/* Footer */}
                <div className="mt-auto flex items-center justify-between">
                  <span className="text-xs text-text-secondary">
                    {agent.expires_at
                      ? `Expires ${formatDate(agent.expires_at)}`
                      : formatDate(agent.created_at)}
                  </span>
                  <span className="text-xs font-medium text-primary opacity-0 group-hover:opacity-100 transition-opacity">
                    Open →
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
