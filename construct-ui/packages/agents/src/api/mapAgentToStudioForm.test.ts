import { describe, expect, it } from 'vitest';
import { mapAgentToStudioForm, buildPhaseFromAgentStatus } from './mapAgentToStudioForm';
import type { AgentStatusResponse } from './agentBuild';

describe('mapAgentToStudioForm', () => {
  it('maps GET agent fields into studio form + ready phase', () => {
    const agent: AgentStatusResponse = {
      agent_id: '1fdc0917-a748-4787-ba85-27f560c7b27d',
      status: 'PUBLISHED',
      name: 'check test Name',
      description: 'agent flow',
      icon: 'bot',
      model: 'bedrock-claude-sonnet-4-5',
      instructions: 'You are helpful.',
      domain: 'Operations',
      business_goal: 'Reduce tickets',
      target_audience: 'Support',
      agent_pattern: 'assistant',
      tone: 'formal',
      style: 'concise',
      success_metrics: ['CSAT'],
      deploy_url: 'https://example.com/agent/',
      knowledge_files: [
        {
          ingestion_id: 'EM-KF-1',
          filename: 'policy.pdf',
          content_type: 'application/pdf',
          size_bytes: 1200,
          collection_id: 'EM-DS-1',
        },
      ],
      catalog_config: {
        listingName: 'check test Name',
        simpleInstructions: { systemPrompt: 'You are helpful.', examples: 'Q→A' },
        modelExpert: { primaryModel: 'bedrock-claude-sonnet-4-5', temperature: 0.2 },
      },
      agent_users: [{ name: 'Alex', user_id: 'u1', permission: 'admin', email: 'a@x.com' }],
    };

    const mapped = mapAgentToStudioForm(agent);
    expect(mapped.form.agentId).toBe(agent.agent_id);
    expect(mapped.form.agentName).toBe('check test Name');
    expect(mapped.form.systemPrompt).toBe('You are helpful.');
    expect(mapped.form.tone).toBe('formal');
    expect(mapped.form.knowledgeFiles[0]?.file_id).toBe('EM-KF-1');
    expect(mapped.form.knowledgeCollectionId).toBe('EM-DS-1');
    expect(mapped.buildPhase).toBe('ready');
    expect(mapped.published).toBe(true);
    expect(mapped.deployUrl).toContain('example.com');
    expect(mapped.completedSteps.has('identity')).toBe(true);
  });

  it('buildPhaseFromAgentStatus covers web statuses', () => {
    expect(buildPhaseFromAgentStatus('PREPARED')).toBe('ready');
    expect(buildPhaseFromAgentStatus('CREATING')).toBe('building');
    expect(buildPhaseFromAgentStatus('FAILED')).toBe('failed');
    expect(buildPhaseFromAgentStatus('NOT_PREPARED')).toBe('idle');
  });
});
