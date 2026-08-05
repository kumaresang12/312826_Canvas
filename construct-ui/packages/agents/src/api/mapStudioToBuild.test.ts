import { describe, expect, it } from 'vitest';
import { INITIAL_STUDIO_FORM_STATE } from '../types/studio';
import {
  buildCompositeInstructions,
  knowledgeFilesMetadata,
  mapStudioFormToBuildPayload,
  mapStudioFormToCreatePayload,
  STUDIO_BUILD_MODEL,
} from './mapStudioToBuild';

describe('mapStudioToBuild', () => {
  it('builds composite instructions and knowledge metadata with collection_id', () => {
    const form = {
      ...INITIAL_STUDIO_FORM_STATE,
      agentName: 'Support Copilot',
      knowledgeCollectionId: 'EM-DS-282695',
      systemPrompt: 'Be helpful.',
      tone: 'neutral' as const,
      responseStyle: 'structured' as const,
      examples: 'Q: hi\nA: hello',
      knowledgeFiles: [
        {
          id: '1',
          name: 'policy.pdf',
          size: 10,
          status: 'success' as const,
          file_id: 'EM-KF-159827',
          upload_id: 'EM-KN-1',
          collection_id: 'EM-DS-282695',
          contentType: 'application/pdf',
        },
        {
          id: '2',
          name: 'bad.pdf',
          size: 10,
          status: 'error' as const,
          file_id: 'EM-KF-2',
        },
      ],
    };

    expect(buildCompositeInstructions(form)).toContain('Be helpful.');
    expect(buildCompositeInstructions(form)).toContain('Tone: neutral');
    expect(knowledgeFilesMetadata(form)).toEqual([
      {
        ingestion_id: 'EM-KF-159827',
        filename: 'policy.pdf',
        content_type: 'application/pdf',
        size_bytes: 10,
        collection_id: 'EM-DS-282695',
      },
    ]);
  });

  it('maps form to build and update payloads with agent_id and em collection_id', () => {
    const form = {
      ...INITIAL_STUDIO_FORM_STATE,
      agentId: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
      agentName: 'Support Copilot',
      agentDescription: 'Helps users',
      businessGoal: 'Reduce tickets',
      category: 'ams',
      systemPrompt: 'Be helpful.',
      intelligenceModel: 'bedrock-claude-haiku-4-5',
      knowledgeCollectionId: 'EM-DS-282695',
      users: [{ name: 'Alex', role: 'admin' as const, userId: 'uid-alex', email: 'alex@example.com' }],
      successMetrics: ['CSAT', ''],
      knowledgeFiles: [
        {
          id: '1',
          name: 'policy_doc.pdf',
          size: 204800,
          status: 'success' as const,
          file_id: 'EM-KF-159827',
          contentType: 'application/pdf',
          collection_id: 'EM-DS-282695',
        },
      ],
    };

    const emConfig = {
      base_url: 'https://em.example.com',
      tenant_id: 'accenture',
      classification_context: 'sop',
      language: 'en',
      similarity_percentage: 60,
      chunk_limit: 10,
      em_token_audience: 'enterprise-memory-backend-core',
    };

    const { buildPayload, updatePayload } = mapStudioFormToBuildPayload(form, emConfig);

    expect(buildPayload.agent_id).toBe('3fa85f64-5717-4562-b3fc-2c963f66afa6');
    expect(buildPayload.name).toBe('Support Copilot');
    expect(buildPayload.model).toBe(STUDIO_BUILD_MODEL);
    expect(buildPayload.protocol).toBe('a2a');
    expect(buildPayload.em_config).toMatchObject({
      collection_id: 'EM-DS-282695',
      ingestion_ids: ['EM-KF-159827'],
    });
    expect(buildPayload.knowledge_files_metadata?.[0]).toMatchObject({
      ingestion_id: 'EM-KF-159827',
      collection_id: 'EM-DS-282695',
      filename: 'policy_doc.pdf',
    });
    expect(buildPayload.agent_users?.[0]).toMatchObject({
      name: 'Alex',
      permission: 'admin',
      user_id: 'uid-alex',
      email: 'alex@example.com',
    });
    expect(buildPayload.success_metrics).toEqual(['CSAT']);
    expect(updatePayload.catalog_config).toMatchObject({ agentMode: 'simple' });
    expect(updatePayload.business_goal).toBe('Reduce tickets');
  });

  it('maps form to create payload with filled fields (not mandatories only)', () => {
    const form = {
      ...INITIAL_STUDIO_FORM_STATE,
      agentName: 'Support Copilot',
      agentDescription: 'Helps users',
      businessGoal: 'Reduce tickets',
      systemPrompt: 'Be helpful.',
      tone: 'neutral' as const,
      responseStyle: 'structured' as const,
      examples: 'Q: hi\nA: hello',
      intelligenceModel: 'bedrock-claude-haiku-4-5',
      agentIcon: 'bot' as const,
    };

    const payload = mapStudioFormToCreatePayload(form);

    expect(payload).toMatchObject({
      name: 'Support Copilot',
      desc: 'Helps users',
      icon: 'bot',
      instruction: buildCompositeInstructions(form),
      instruction_template: 'structured',
      protocol: 'a2a',
      model: 'bedrock-claude-haiku-4-5',
      kf_count: 0,
      tools: [],
      environment: 'dev',
      business_goal: 'Reduce tickets',
      tone: 'neutral',
      style: 'structured',
    });
    expect(payload.instruction).toContain('Tone: neutral');
    expect(payload.instruction).toContain('Q: hi');
    expect(payload.catalog_config).toBeUndefined();
  });

  it('omits tone and style from create payload when unset', () => {
    const form = {
      ...INITIAL_STUDIO_FORM_STATE,
      agentName: 'Support Copilot',
      systemPrompt: 'Be helpful.',
    };
    const payload = mapStudioFormToCreatePayload(form);
    expect(payload.tone).toBeUndefined();
    expect(payload.style).toBeUndefined();
    expect(payload.instruction).toBe('Be helpful.');
    expect(payload.instruction).not.toContain('Response Style');
  });
});
