/**
 * Mock project data for Control Plane — Project Management module.
 * Follows the real API schema (ListProjectItemWithMetadata / GetProjectResponse)
 * so that wiring to the real API later only requires swapping the data source.
 */

import type { ListProjectItemWithMetadata } from '../../api/session-api';

// ── Mock list items ────────────────────────────────────────────────────────────
export const MOCK_CP_PROJECTS: ListProjectItemWithMetadata[] = [
  {
    project_id: 'cp-proj-001',
    project_name: 'Application Rationalization — Bluewave',
    description:
      'Streamline and modernize legacy applications to reduce technical debt and improve operational efficiency across the organization.',
    client: 'Pacific Holdings',
    industry: ['Financial Services', 'Technology'],
    project_type: 'Opportunity',
    status: 'Active',
    project_start_date: '2025-01-15T00:00:00Z',
    project_end_date: '2025-07-31T00:00:00Z',
    team_members: [
      { id: 'u1', first_name: 'Sarah',   last_name: 'Connor',   role: 'Project Lead' },
      { id: 'u2', first_name: 'John',    last_name: 'Smith',    role: 'Analyst' },
      { id: 'u3', first_name: 'Mike',    last_name: 'Johnson',  role: 'Engineer' },
    ],
    models: ['gpt-4o', 'claude-3-5-sonnet'],
    agent_selection_policy: 'auto',
    createdByMe: true,
    assignedToMe: true,
  },
  {
    project_id: 'cp-proj-002',
    project_name: 'SAP S/4HANA Migration',
    description:
      'Migrate from legacy SAP ECC to S/4HANA to enable real-time analytics and improve business process efficiency.',
    client: 'Acme Corporation',
    industry: ['Manufacturing', 'Supply Chain'],
    project_type: 'Opportunity',
    status: 'Active',
    project_start_date: '2024-11-01T00:00:00Z',
    project_end_date: '2025-06-30T00:00:00Z',
    team_members: [
      { id: 'u4', first_name: 'Alice',   last_name: 'Wong',     role: 'Architect' },
      { id: 'u5', first_name: 'Bob',     last_name: 'Martinez', role: 'Consultant' },
    ],
    models: ['gpt-4o'],
    agent_selection_policy: 'manual',
    createdByMe: false,
    assignedToMe: true,
  },
  {
    project_id: 'cp-proj-003',
    project_name: 'Cloud Cost Optimization',
    description:
      'Analyze and optimize cloud infrastructure spending to reduce costs while maintaining performance and reliability.',
    client: 'Global Enterprises Inc.',
    industry: ['Technology'],
    project_type: 'Pre Opportunity',
    status: 'Draft',
    project_start_date: '2025-03-01T00:00:00Z',
    project_end_date: '2025-09-30T00:00:00Z',
    team_members: [
      { id: 'u6', first_name: 'Carol',   last_name: 'Davis',    role: 'FinOps Lead' },
      { id: 'u7', first_name: 'David',   last_name: 'Kim',      role: 'Engineer' },
      { id: 'u8', first_name: 'Emma',    last_name: 'Brown',    role: 'Analyst' },
    ],
    models: ['gpt-4o', 'claude-3-5-sonnet', 'gemini-1.5-pro'],
    agent_selection_policy: 'auto',
    createdByMe: true,
    assignedToMe: false,
  },
  {
    project_id: 'cp-proj-004',
    project_name: 'ITSM Modernization — ServiceNow',
    description:
      'Implement AI-assisted ticket routing and resolution workflows on ServiceNow to reduce MTTR and improve agent productivity.',
    client: 'Nexus Health Systems',
    industry: ['Healthcare', 'Technology'],
    project_type: 'ITSM',
    status: 'Active',
    project_start_date: '2025-02-01T00:00:00Z',
    project_end_date: '2025-12-31T00:00:00Z',
    team_members: [
      { id: 'u9',  first_name: 'Frank',  last_name: 'Wilson',   role: 'Lead' },
      { id: 'u10', first_name: 'Grace',  last_name: 'Lee',      role: 'PM' },
    ],
    models: ['gpt-4o'],
    agent_selection_policy: 'policy-itsm',
    createdByMe: false,
    assignedToMe: false,
  },
  {
    project_id: 'cp-proj-005',
    project_name: 'Regulatory Compliance Automation',
    description:
      'Automate compliance reporting and evidence collection for SOC 2 Type II and ISO 27001 across all business units.',
    client: 'Sterling Capital',
    industry: ['Financial Services', 'Compliance'],
    project_type: 'Opportunity',
    status: 'Archived',
    project_start_date: '2024-06-01T00:00:00Z',
    project_end_date: '2024-12-31T00:00:00Z',
    team_members: [
      { id: 'u11', first_name: 'Henry',  last_name: 'Adams',    role: 'Compliance Lead' },
    ],
    models: ['claude-3-5-sonnet'],
    agent_selection_policy: 'manual',
    createdByMe: true,
    assignedToMe: false,
  },
];

// ── Detailed project mock (for detail view) ────────────────────────────────────
export const MOCK_CP_PROJECT_DETAILS: Record<string, {
  project_id: string;
  project_name: string;
  description: string | null;
  client: string | null;
  industry: string[];
  project_type: string | null;
  status: string | null;
  project_start_date: string | null;
  project_end_date: string | null;
  team_members: { id: string; first_name: string; last_name: string; role: string; email?: string }[];
  models: string[];
  agent_selection_policy: string | null;
  context: { title: string; description: string }[];
  external_config: { itsm?: { github_url?: string; github_branch?: string } | null } | null;
  created_at: string;
  updated_at: string;
}> = {
  'cp-proj-001': {
    project_id: 'cp-proj-001',
    project_name: 'Application Rationalization — Bluewave',
    description: 'Streamline and modernize legacy applications to reduce technical debt and improve operational efficiency across the organization. This project covers assessment, prioritization, and migration planning.',
    client: 'Pacific Holdings',
    industry: ['Financial Services', 'Technology'],
    project_type: 'Opportunity',
    status: 'Active',
    project_start_date: '2025-01-15T00:00:00Z',
    project_end_date: '2025-07-31T00:00:00Z',
    team_members: [
      { id: 'u1', first_name: 'Sarah',  last_name: 'Connor',  role: 'Project Lead',  email: 'sarah.connor@example.com' },
      { id: 'u2', first_name: 'John',   last_name: 'Smith',   role: 'Analyst',       email: 'john.smith@example.com' },
      { id: 'u3', first_name: 'Mike',   last_name: 'Johnson', role: 'Engineer',      email: 'mike.j@example.com' },
    ],
    models: ['gpt-4o', 'claude-3-5-sonnet'],
    agent_selection_policy: 'auto',
    context: [
      { title: 'Project Brief', description: 'Initial scoping document for application rationalization initiative.' },
      { title: 'Current Architecture', description: 'As-is state of the application landscape at Pacific Holdings.' },
    ],
    external_config: null,
    created_at: '2025-01-10T09:00:00Z',
    updated_at: '2025-06-01T14:30:00Z',
  },
  'cp-proj-002': {
    project_id: 'cp-proj-002',
    project_name: 'SAP S/4HANA Migration',
    description: 'Migrate from legacy SAP ECC to S/4HANA to enable real-time analytics and improve business process efficiency.',
    client: 'Acme Corporation',
    industry: ['Manufacturing', 'Supply Chain'],
    project_type: 'Opportunity',
    status: 'Active',
    project_start_date: '2024-11-01T00:00:00Z',
    project_end_date: '2025-06-30T00:00:00Z',
    team_members: [
      { id: 'u4', first_name: 'Alice', last_name: 'Wong',     role: 'Architect',   email: 'alice.wong@example.com' },
      { id: 'u5', first_name: 'Bob',   last_name: 'Martinez', role: 'Consultant',  email: 'bob.m@example.com' },
    ],
    models: ['gpt-4o'],
    agent_selection_policy: 'manual',
    context: [],
    external_config: null,
    created_at: '2024-10-28T11:00:00Z',
    updated_at: '2025-05-20T10:00:00Z',
  },
  'cp-proj-003': {
    project_id: 'cp-proj-003',
    project_name: 'Cloud Cost Optimization',
    description: 'Analyze and optimize cloud infrastructure spending to reduce costs while maintaining performance and reliability.',
    client: 'Global Enterprises Inc.',
    industry: ['Technology'],
    project_type: 'Pre Opportunity',
    status: 'Draft',
    project_start_date: '2025-03-01T00:00:00Z',
    project_end_date: '2025-09-30T00:00:00Z',
    team_members: [
      { id: 'u6', first_name: 'Carol', last_name: 'Davis', role: 'FinOps Lead', email: 'carol.d@example.com' },
      { id: 'u7', first_name: 'David', last_name: 'Kim',   role: 'Engineer',    email: 'david.k@example.com' },
      { id: 'u8', first_name: 'Emma',  last_name: 'Brown', role: 'Analyst',     email: 'emma.b@example.com' },
    ],
    models: ['gpt-4o', 'claude-3-5-sonnet', 'gemini-1.5-pro'],
    agent_selection_policy: 'auto',
    context: [
      { title: 'Cloud Spend Report', description: 'Monthly AWS/Azure/GCP spend breakdown for Q1 2025.' },
    ],
    external_config: null,
    created_at: '2025-02-20T08:00:00Z',
    updated_at: '2025-03-15T09:00:00Z',
  },
  'cp-proj-004': {
    project_id: 'cp-proj-004',
    project_name: 'ITSM Modernization — ServiceNow',
    description: 'Implement AI-assisted ticket routing and resolution workflows on ServiceNow to reduce MTTR and improve agent productivity.',
    client: 'Nexus Health Systems',
    industry: ['Healthcare', 'Technology'],
    project_type: 'ITSM',
    status: 'Active',
    project_start_date: '2025-02-01T00:00:00Z',
    project_end_date: '2025-12-31T00:00:00Z',
    team_members: [
      { id: 'u9',  first_name: 'Frank', last_name: 'Wilson', role: 'Lead', email: 'frank.w@example.com' },
      { id: 'u10', first_name: 'Grace', last_name: 'Lee',    role: 'PM',   email: 'grace.l@example.com' },
    ],
    models: ['gpt-4o'],
    agent_selection_policy: 'policy-itsm',
    context: [],
    external_config: {
      itsm: { github_url: 'https://github.com/nexus-health/itsm-automation', github_branch: 'main' },
    },
    created_at: '2025-01-25T07:00:00Z',
    updated_at: '2025-06-10T12:00:00Z',
  },
  'cp-proj-005': {
    project_id: 'cp-proj-005',
    project_name: 'Regulatory Compliance Automation',
    description: 'Automate compliance reporting and evidence collection for SOC 2 Type II and ISO 27001 across all business units.',
    client: 'Sterling Capital',
    industry: ['Financial Services', 'Compliance'],
    project_type: 'Opportunity',
    status: 'Archived',
    project_start_date: '2024-06-01T00:00:00Z',
    project_end_date: '2024-12-31T00:00:00Z',
    team_members: [
      { id: 'u11', first_name: 'Henry', last_name: 'Adams', role: 'Compliance Lead', email: 'henry.a@example.com' },
    ],
    models: ['claude-3-5-sonnet'],
    agent_selection_policy: 'manual',
    context: [],
    external_config: null,
    created_at: '2024-05-30T10:00:00Z',
    updated_at: '2025-01-05T08:00:00Z',
  },
};
