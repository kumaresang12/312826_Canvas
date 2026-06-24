import type { Slo } from '../../types/controlPlane';

export const MOCK_SLOS: Slo[] = [
  {
    id: 'slo-001',
    name: 'LLM API Availability',
    description: 'Percentage of LLM requests that succeed (non-5xx response)',
    targetPercentage: 99.9,
    actualPercentage: 99.97,
    errorBudgetRemaining: 82,
    window: '30d',
    status: 'healthy',
  },
  {
    id: 'slo-002',
    name: 'Agent Task Completion',
    description: 'Percentage of agent runs that complete successfully within timeout',
    targetPercentage: 95.0,
    actualPercentage: 94.7,
    errorBudgetRemaining: 18,
    window: '30d',
    status: 'at-risk',
  },
  {
    id: 'slo-003',
    name: 'HITL Response Time',
    description: 'Percentage of HITL tasks acknowledged within 15 minutes',
    targetPercentage: 90.0,
    actualPercentage: 91.2,
    errorBudgetRemaining: 61,
    window: '7d',
    status: 'healthy',
  },
  {
    id: 'slo-004',
    name: 'p99 Latency < 5s',
    description: 'Percentage of LLM requests where p99 latency is below 5 seconds',
    targetPercentage: 99.0,
    actualPercentage: 97.8,
    errorBudgetRemaining: 0,
    window: '7d',
    status: 'breached',
  },
];
