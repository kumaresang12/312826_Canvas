import { describe, it, expect } from 'vitest';
import {
  validateIdentityStep,
  validateInstructionsStep,
  validateModelStep,
  validateKnowledgeStep,
  validateReviewStep,
  canNavigateToStep,
  assessPromptHealth,
  mapPromptHealthApiResponse,
  createKnowledgeFilesFromList,
  mapKnowledgeApiFileStatus,
  knowledgeFileStatusLabel,
  knowledgeFileTypeLabel,
  filterGuardrailPolicies,
  toEmUploadPolicyIds,
  GUARDRAIL_POLICIES,
  SIMPLE_STEPS,
  INITIAL_STUDIO_FORM_STATE,
  INITIAL_AGENT_SETTINGS_STATE,
  sampleTelemetryPayload,
  isAgentNameTaken,
  isDuplicateUser,
  canSaveStudioDraft,
  canTestOrPublishStudio,
  isCustomAgentIcon,
  customAgentIconIndex,
} from './studio';

describe('studio types helpers', () => {
  it('validateIdentityStep requires name and category', () => {
    expect(validateIdentityStep(INITIAL_STUDIO_FORM_STATE)).toBe(false);
    expect(INITIAL_STUDIO_FORM_STATE.customAgentIcons).toEqual([]);
    expect(INITIAL_STUDIO_FORM_STATE.tone).toBe('');
    expect(INITIAL_STUDIO_FORM_STATE.responseStyle).toBe('');
    expect(INITIAL_STUDIO_FORM_STATE.users).toEqual([{ name: '', role: 'editor' }]);
    expect(
      validateIdentityStep({
        ...INITIAL_STUDIO_FORM_STATE,
        agentName: 'A',
        category: 'ams',
      }),
    ).toBe(true);
    expect(
      validateIdentityStep({
        ...INITIAL_STUDIO_FORM_STATE,
        agentName: 'A',
        category: 'other',
        customCategory: '',
      }),
    ).toBe(false);
    expect(
      validateIdentityStep({
        ...INITIAL_STUDIO_FORM_STATE,
        agentName: 'A',
        category: 'other',
        customCategory: 'Custom Ops',
      }),
    ).toBe(true);
  });

  it('rejects duplicate agent names and users', () => {
    expect(isAgentNameTaken('Support Copilot', ['support copilot'])).toBe(true);
    expect(
      validateIdentityStep(
        {
          ...INITIAL_STUDIO_FORM_STATE,
          agentName: 'Support Copilot',
          category: 'ams',
        },
        ['Support Copilot'],
      ),
    ).toBe(false);
    expect(
      isDuplicateUser(
        [
          { name: 'ada@co.com', role: 'viewer' },
          { name: 'Ada@co.com', role: 'editor' },
        ],
        1,
      ),
    ).toBe(true);
    expect(
      isDuplicateUser(
        [
          { name: 'Ada', role: 'viewer', userId: 'u-1' },
          { name: 'Other', role: 'editor', userId: 'u-1' },
        ],
        1,
      ),
    ).toBe(true);
  });

  it('save draft gates on identity; test/publish need later mandatories', () => {
    const identityReady = {
      ...INITIAL_STUDIO_FORM_STATE,
      agentName: 'Bot',
      category: 'ams',
    };
    expect(canSaveStudioDraft(identityReady)).toBe(true);
    expect(canTestOrPublishStudio(identityReady)).toBe(false);
    expect(
      canTestOrPublishStudio({
        ...identityReady,
        systemPrompt: 'You are helpful.',
        intelligenceModel: 'claude-haiku-4-5',
      }),
    ).toBe(true);
  });

  it('validateInstructionsStep requires system prompt', () => {
    expect(validateInstructionsStep(INITIAL_STUDIO_FORM_STATE)).toBe(false);
    expect(
      validateInstructionsStep({
        ...INITIAL_STUDIO_FORM_STATE,
        systemPrompt: 'You are a helpful support agent.',
      }),
    ).toBe(true);
  });

  it('validateModelStep requires intelligence model', () => {
    expect(
      validateModelStep({
        ...INITIAL_STUDIO_FORM_STATE,
        intelligenceModel: '',
      }),
    ).toBe(false);
    expect(
      validateModelStep({
        ...INITIAL_STUDIO_FORM_STATE,
        intelligenceModel: 'claude-haiku-4-5',
      }),
    ).toBe(true);
  });

  it('validateReviewStep requires agent name', () => {
    expect(validateReviewStep(INITIAL_STUDIO_FORM_STATE)).toBe(false);
    expect(
      validateReviewStep({
        ...INITIAL_STUDIO_FORM_STATE,
        agentName: 'Support Copilot',
      }),
    ).toBe(true);
  });

  it('validateKnowledgeStep blocks Continue on failed or uploading files', () => {
    expect(validateKnowledgeStep(INITIAL_STUDIO_FORM_STATE)).toBe(true);
    expect(
      validateKnowledgeStep({
        ...INITIAL_STUDIO_FORM_STATE,
        knowledgeFiles: [
          {
            id: '1',
            name: 'ok.pdf',
            size: 10,
            status: 'success',
          },
        ],
      }),
    ).toBe(true);
    expect(
      validateKnowledgeStep({
        ...INITIAL_STUDIO_FORM_STATE,
        knowledgeFiles: [
          {
            id: '1',
            name: 'bad.pdf',
            size: 10,
            status: 'error',
            errorMessage: 'Upload denied',
          },
        ],
      }),
    ).toBe(false);
    expect(
      validateKnowledgeStep({
        ...INITIAL_STUDIO_FORM_STATE,
        knowledgeFiles: [
          {
            id: '1',
            name: 'api-failed.pdf',
            size: 10,
            status: 'processing',
            apiStatus: 'failed',
          },
        ],
      }),
    ).toBe(false);
    expect(
      validateKnowledgeStep({
        ...INITIAL_STUDIO_FORM_STATE,
        knowledgeFiles: [
          {
            id: '1',
            name: 'failed-reason.pdf',
            size: 10,
            status: 'processing',
            apiStatus: 'draft',
            errorMessage: 'Content violates policy XYZ',
          },
        ],
      }),
    ).toBe(false);
    expect(
      validateKnowledgeStep({
        ...INITIAL_STUDIO_FORM_STATE,
        knowledgeFiles: [
          {
            id: '1',
            name: 'wait.pdf',
            size: 10,
            status: 'uploading',
          },
        ],
      }),
    ).toBe(false);
  });

  it('mapKnowledgeApiFileStatus maps completed/failed/draft; error text from failure_reason only', () => {
    expect(mapKnowledgeApiFileStatus('completed')).toEqual({ status: 'success' });
    expect(mapKnowledgeApiFileStatus('failed', 'policy')).toEqual({
      status: 'error',
      errorMessage: 'policy',
    });
    expect(mapKnowledgeApiFileStatus('failed')).toEqual({ status: 'error' });
    expect(mapKnowledgeApiFileStatus('Draft')).toEqual({ status: 'processing' });
    expect(mapKnowledgeApiFileStatus('PENDING')).toEqual({ status: 'processing' });
  });

  it('knowledgeFileStatusLabel uses API status from response as-is', () => {
    expect(
      knowledgeFileStatusLabel({
        id: '1',
        name: 'a.pdf',
        size: 1,
        status: 'processing',
        apiStatus: 'Draft',
      }),
    ).toBe('Draft');
    expect(
      knowledgeFileStatusLabel({
        id: '2',
        name: 'b.pdf',
        size: 1,
        status: 'success',
        apiStatus: 'completed',
      }),
    ).toBe('completed');
    expect(
      knowledgeFileStatusLabel({
        id: '3',
        name: 'c.pdf',
        size: 1,
        status: 'uploading',
      }),
    ).toBe('Uploading');
    expect(
      knowledgeFileTypeLabel({
        id: '1',
        name: 'a.pdf',
        size: 1,
        status: 'success',
        contentType: 'application/pdf',
      }),
    ).toBe('Document');
  });

  it('createKnowledgeFilesFromList appends uploading files with File refs', () => {
    const file = new File(['hello'], 'policy.pdf', { type: 'application/pdf' });
    const result = createKnowledgeFilesFromList([], [file]);
    expect(result.error).toBeNull();
    expect(result.added).toHaveLength(1);
    expect(result.files).toHaveLength(1);
    expect(result.files[0].name).toBe('policy.pdf');
    expect(result.files[0].status).toBe('uploading');
    expect(result.files[0].file).toBe(file);
  });

  it('filterGuardrailPolicies filters by category and search', () => {
    expect(GUARDRAIL_POLICIES).toHaveLength(15);
    const security = filterGuardrailPolicies(GUARDRAIL_POLICIES, '', 'security');
    expect(security).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'domain-isolation', category: 'security' }),
        expect.objectContaining({ id: 'prompt-injection-shield', category: 'security' }),
        expect.objectContaining({
          id: 'prompt-classifier',
          category: 'security',
          selectionDisabled: true,
        }),
        expect.objectContaining({
          id: 'document-supporting-policies',
          category: 'security',
          selectionDisabled: true,
        }),
      ]),
    );
    expect(security.filter((p) => p.selectionDisabled)).toHaveLength(6);
    expect(
      filterGuardrailPolicies(GUARDRAIL_POLICIES, 'HIPAA', 'all').map((p) => p.id),
    ).toEqual(['hipaa-compliance']);
    expect(
      filterGuardrailPolicies(GUARDRAIL_POLICIES, '', 'data-governance').map((p) => p.id),
    ).toEqual(['pii-detection-at-upload']);
  });

  it('toEmUploadPolicyIds maps each Guardrail 1:1 to its EM upload policy id', () => {
    expect(toEmUploadPolicyIds([])).toEqual([]);
    expect(toEmUploadPolicyIds(['prompt-injection-shield'])).toEqual([]);
    expect(toEmUploadPolicyIds(['hipaa-compliance'])).toEqual([]);
    expect(toEmUploadPolicyIds(['pii-detection-at-upload'])).toEqual(['pol-0004-uploadpii']);
    expect(toEmUploadPolicyIds(['file-size-limit'])).toEqual(['pol-0002-uploadfilesize']);
    expect(
      toEmUploadPolicyIds([
        'pii-detection-at-upload',
        'file-size-limit',
        'pii-detection-at-upload',
      ]),
    ).toEqual(['pol-0004-uploadpii', 'pol-0002-uploadfilesize']);
  });

  it('assessPromptHealth returns null for empty prompt and scores filled prompts', () => {
    expect(assessPromptHealth('', 'neutral')).toBeNull();
    const health = assessPromptHealth(
      'You are a support agent for customers. Never share secrets. Escalate via HITL when needed.',
      'empathetic',
    );
    expect(health).not.toBeNull();
    expect(health!.flags.boundaries).toBe(true);
    expect(health!.flags.escalation).toBe(true);
    expect(health!.score).toBeGreaterThan(0);
    expect(health!.scoreLabel).toMatch(/\/10$/);
    expect(health!.rating).toMatch(/Strong|Moderate|Weak/);
  });

  it('mapPromptHealthApiResponse maps backend fields like web Instructions', () => {
    const mapped = mapPromptHealthApiResponse({
      score: 7.2,
      score_label: '7/10',
      rating: 'Moderate',
      flags: { clarity: true, boundaries: false, tone: true, escalation: true, audience: false },
    });
    expect(mapped.score).toBe(7.2);
    expect(mapped.scoreLabel).toBe('7/10');
    expect(mapped.rating).toBe('Moderate');
    expect(mapped.flags.clarity).toBe(true);
    expect(mapped.flags.boundaries).toBe(false);
  });

  it('custom agent icon helpers parse custom:N values', () => {
    expect(isCustomAgentIcon('bot')).toBe(false);
    expect(isCustomAgentIcon('custom:2')).toBe(true);
    expect(customAgentIconIndex('custom:2')).toBe(2);
  });

  it('agentSettings defaults match Lovable marketplace listing', () => {
    expect(INITIAL_STUDIO_FORM_STATE.agentSettings).toEqual(INITIAL_AGENT_SETTINGS_STATE);
    expect(INITIAL_AGENT_SETTINGS_STATE.openSection).toBe('listing');
    expect(INITIAL_AGENT_SETTINGS_STATE.tags).toEqual(['ai', 'assistant']);
    expect(INITIAL_AGENT_SETTINGS_STATE.accessWho).toBe('anyone');
    expect(INITIAL_AGENT_SETTINGS_STATE.memoryStrategy).toBe('full');
    const payload = JSON.parse(sampleTelemetryPayload('Support Copilot', 'control-plane'));
    expect(payload.routing).toBe('control-plane');
    expect(payload.agentIdentifier).toContain('Support-Copilot');
  });

  it('canNavigateToStep allows completed or previous steps', () => {
    const completed = new Set<(typeof SIMPLE_STEPS)[number]>(['identity']);
    expect(SIMPLE_STEPS).toHaveLength(10);
    expect(SIMPLE_STEPS.indexOf('guardrails')).toBeLessThan(SIMPLE_STEPS.indexOf('knowledge'));
    expect(
      canNavigateToStep('instructions', 'identity', completed, SIMPLE_STEPS),
    ).toBe(true);
    expect(canNavigateToStep('model', 'identity', completed, SIMPLE_STEPS)).toBe(false);
    expect(canNavigateToStep('identity', 'instructions', completed, SIMPLE_STEPS)).toBe(
      true,
    );
  });
});
