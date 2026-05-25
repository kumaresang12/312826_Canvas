import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

import { ROUTE_PATHS } from '../router/paths';

export default function AgentNewPage() {
  const navigate = useNavigate();

  useEffect(() => {
    // Redirect to the Canvas (strategy) route with agent creation flag
    // so it renders inside the tab shell with the chat panel on the right.
    navigate(ROUTE_PATHS.STRATEGY, {
      state: { openAgentCreation: true },
      replace: true,
    });
  }, [navigate]);

  return null;
}
