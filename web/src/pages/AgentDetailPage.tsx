import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';

import { getAgentStatus, type AgentStatusResponse } from '../api/agent-api';
import CreateAgentPage from '../components/agent-creation/CreateAgentPage';
import { ROUTE_PATHS } from '../router/paths';

export default function AgentDetailPage() {
  const { t: tPages } = useTranslation('pages');
  const { agentId } = useParams<{ agentId: string }>();
  const navigate = useNavigate();
  const [agent, setAgent] = useState<AgentStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const failedToLoadMsg = tPages('agentDetail?.failedToLoad');

  useEffect(() => {
    if (!agentId) return;
    const fetchAgent = async () => {
      try {
        const data = await getAgentStatus(agentId);
        setAgent(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : failedToLoadMsg);
      } finally {
        setLoading(false);
      }
    };
    void fetchAgent();
  }, [agentId, failedToLoadMsg]);

  const handleClose = () => navigate(`${ROUTE_PATHS.HOME}/agents`);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full py-24 text-text-secondary text-sm">
        {tPages('agentDetail?.loading')}
      </div>
    );
  }

  if (error || !agent) {
    return (
      <div className="flex flex-col items-center justify-center h-full py-24 gap-3">
        <p className="text-red-500 text-sm">{error ?? tPages('agentDetail?.notFound')}</p>
        <button
          className="text-sm text-primary underline"
          onClick={handleClose}
        >
          {tPages('agentDetail?.backToAgents')}
        </button>
      </div>
    );
  }

  return <CreateAgentPage initialAgent={agent} onClose={handleClose} />;
}
