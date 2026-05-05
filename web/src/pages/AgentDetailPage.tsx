import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { getAgentStatus, type AgentStatusResponse } from '../api/agent-api';
import CreateAgentPage from '../components/agent-creation/CreateAgentPage';
import { ROUTE_PATHS } from '../router/routes';

export default function AgentDetailPage() {
  const { agentId } = useParams<{ agentId: string }>();
  const navigate = useNavigate();
  const [agent, setAgent] = useState<AgentStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!agentId) return;
    const fetchAgent = async () => {
      try {
        const data = await getAgentStatus(agentId);
        setAgent(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load agent');
      } finally {
        setLoading(false);
      }
    };
    void fetchAgent();
  }, [agentId]);

  const handleClose = () => navigate(`${ROUTE_PATHS.HOME}/agents`);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full py-24 text-text-secondary text-sm">
        Loading agent…
      </div>
    );
  }

  if (error || !agent) {
    return (
      <div className="flex flex-col items-center justify-center h-full py-24 gap-3">
        <p className="text-red-500 text-sm">{error ?? 'Agent not found'}</p>
        <button
          className="text-sm text-primary underline"
          onClick={handleClose}
        >
          Back to Agents
        </button>
      </div>
    );
  }

  return <CreateAgentPage initialAgent={agent} onClose={handleClose} />;
}
