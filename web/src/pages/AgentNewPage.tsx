import { useNavigate } from 'react-router-dom';

import CreateAgentPage from '../components/agent-creation/CreateAgentPage';
import { ROUTE_PATHS } from '../router/routes';

export default function AgentNewPage() {
  const navigate = useNavigate();
  return (
    <CreateAgentPage onClose={() => navigate(`${ROUTE_PATHS.HOME}/agents`)} />
  );
}
