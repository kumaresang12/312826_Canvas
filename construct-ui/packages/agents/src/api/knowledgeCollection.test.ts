import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  uploadKnowledgeFiles,
  getCollectionStatus,
  deleteCollectionFile,
  normalizeKnowledgeUploadResponse,
  matchUploadFileMetas,
  parseKnowledgeApiErrorBody,
} from './knowledgeCollection';

describe('knowledgeCollection API', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    globalThis.fetch = vi.fn();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('parseKnowledgeApiErrorBody reads backend detail shapes for upload-knowledge-file', () => {
    expect(
      parseKnowledgeApiErrorBody({
        detail: 'Too many files uploaded. Maximum allowed files per request is 20.',
      }),
    ).toBe('Too many files uploaded. Maximum allowed files per request is 20.');
    expect(
      parseKnowledgeApiErrorBody({ detail: 'Knowledge file upload failed.' }),
    ).toBe('Knowledge file upload failed.');
    expect(
      parseKnowledgeApiErrorBody({
        detail: [{ msg: 'Field required', loc: ['body', 'agent_id'] }],
      }),
    ).toBe('Field required');
    expect(parseKnowledgeApiErrorBody({ message: 'Unauthorized' })).toBe('Unauthorized');
    expect(parseKnowledgeApiErrorBody({})).toBeNull();
  });

  it('uploadKnowledgeFiles throws backend detail on non-OK', async () => {
    vi.mocked(globalThis.fetch).mockResolvedValue({
      ok: false,
      status: 400,
      statusText: 'Bad Request',
      json: async () => ({
        detail:
          "File type 'application/zip' is not allowed for file 'x.zip'. Allowed types: .pdf",
      }),
    } as Response);

    await expect(
      uploadKnowledgeFiles({
        files: [new File(['x'], 'x.zip', { type: 'application/zip' })],
        agentId: 'agent-1',
      }),
    ).rejects.toThrow(
      "File type 'application/zip' is not allowed for file 'x.zip'. Allowed types: .pdf",
    );
  });

  it('uploadKnowledgeFiles POSTs multipart, then immediately GETs collection status', async () => {
    const payload = {
      collection_id: 'EM-DS-282695',
      upload_id: 'EM-KN-676289',
      agent_id: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
      collection_status: 'Processing',
      bucket: 'riai-artifacts',
      files: [
        {
          file_name: 'policy_doc.pdf',
          object_path: 'agents/3fa85f64/policy_doc.pdf',
          size: 204800,
          content_type: 'application/pdf',
          file_id: 'EM-KF-159827',
          status: 'Draft',
          failure_reason: null,
        },
        {
          file_name: 'notes.txt',
          object_path: 'agents/3fa85f64/notes.txt',
          size: 128,
          content_type: 'text/plain',
          file_id: 'EM-KF-159828',
          status: 'Draft',
          failure_reason: null,
        },
      ],
    };

    const statusPayload = {
      agent_id: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
      collection_id: 'EM-DS-282695',
      collection_status: 'Completed',
      files: [
        {
          file_id: 'EM-KF-159827',
          upload_id: 'EM-KN-676289',
          file_name: 'policy_doc.pdf',
          status: 'completed',
          failure_reason: null,
        },
        {
          file_id: 'EM-KF-159828',
          upload_id: 'EM-KN-676289',
          file_name: 'notes.txt',
          status: 'completed',
          failure_reason: null,
        },
      ],
    };

    vi.mocked(globalThis.fetch)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => payload,
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => statusPayload,
      } as Response);

    const pdf = new File(['pdf'], 'policy_doc.pdf', { type: 'application/pdf' });
    const txt = new File(['txt'], 'notes.txt', { type: 'text/plain' });
    const result = await uploadKnowledgeFiles({
      files: [pdf, txt],
      agentId: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
      agentName: 'My Agent',
      policyIds: ['pol_abc123', 'pol_def456'],
    });

    expect(globalThis.fetch).toHaveBeenNthCalledWith(
      1,
      expect.stringMatching(/\/v1\/agents\/upload-knowledge-file$/),
      expect.objectContaining({
        method: 'POST',
        credentials: 'include',
        body: expect.any(FormData),
      }),
    );
    expect(globalThis.fetch).toHaveBeenNthCalledWith(
      2,
      expect.stringMatching(
        /\/v1\/agents\/collections\/EM-DS-282695\/agents\/3fa85f64-5717-4562-b3fc-2c963f66afa6\/status$/,
      ),
      expect.objectContaining({ method: 'GET', credentials: 'include' }),
    );

    const body = vi.mocked(globalThis.fetch).mock.calls[0][1]?.body as FormData;
    expect(body.get('agent_id')).toBe('3fa85f64-5717-4562-b3fc-2c963f66afa6');
    expect(body.get('agent_name')).toBe('My Agent');
    expect(body.get('policy_ids')).toBe(JSON.stringify(['pol_abc123', 'pol_def456']));
    expect(body.getAll('file')).toHaveLength(2);
    expect(result.polled_status).toEqual(statusPayload);
    expect(result.collection_status).toBe('Completed');
    expect(result.status_error).toBeNull();
  });

  it('matchUploadFileMetas pairs by upload order', () => {
    const paired = matchUploadFileMetas(
      [{ name: 'a.pdf' }, { name: 'b.pdf' }],
      [
        {
          file_name: 'a.pdf',
          object_path: 'x/a.pdf',
          size: 1,
          content_type: 'application/pdf',
          file_id: 'EM-KF-1',
          status: 'Draft',
        },
        {
          file_name: 'b.pdf',
          object_path: 'x/b.pdf',
          size: 2,
          content_type: 'application/pdf',
          file_id: 'EM-KF-2',
          status: 'Draft',
        },
      ],
    );
    expect(paired[0].meta?.file_id).toBe('EM-KF-1');
    expect(paired[1].meta?.file_id).toBe('EM-KF-2');
  });

  it('uploadKnowledgeFiles normalizes legacy ingestion_id / em_response shape', async () => {
    const legacy = {
      file_name: 'check1.pdf',
      ingestion_id: 'd4f911d7-09a5-4e20-b12e-402a22001d2c',
      object_path: 'riai-sec/agent-knowledge-base/x/check1.pdf',
      bucket: 'canvas-bucket',
      size: 16538,
      content_type: 'application/pdf',
      em_response: {
        ingestion_id: 'd4f911d7-09a5-4e20-b12e-402a22001d2c',
        ingestion_status: 'PENDING',
        documents: [
          {
            document_id: '46412b2a-d7f1-4e65-a545-03f3ccfb34c6',
            filename: 'check1.pdf',
            status: 'PENDING',
          },
        ],
      },
    };

    vi.mocked(globalThis.fetch).mockResolvedValue({
      ok: true,
      json: async () => legacy,
    } as Response);

    const file = new File(['pdf'], 'check1.pdf', { type: 'application/pdf' });
    const result = await uploadKnowledgeFiles({
      files: [file],
      agentId: 'agent-uuid',
    });

    expect(result).toEqual({
      collection_id: '',
      upload_id: 'd4f911d7-09a5-4e20-b12e-402a22001d2c',
      agent_id: 'agent-uuid',
      collection_status: 'PENDING',
      bucket: 'canvas-bucket',
      supportsCollectionApis: false,
      polled_status: null,
      status_error: null,
      files: [
        {
          file_name: 'check1.pdf',
          object_path: 'riai-sec/agent-knowledge-base/x/check1.pdf',
          size: 16538,
          content_type: 'application/pdf',
          file_id: '46412b2a-d7f1-4e65-a545-03f3ccfb34c6',
          status: 'PENDING',
          failure_reason: null,
        },
      ],
    });
  });

  it('normalizeKnowledgeUploadResponse rejects unknown shapes', () => {
    expect(() => normalizeKnowledgeUploadResponse({ ok: true }, 'agent')).toThrow(
      /Unexpected upload-knowledge-file response/,
    );
  });

  it('getCollectionStatus GETs collection status path', async () => {
    const payload = {
      agent_id: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
      collection_id: 'EM-DS-282695',
      collection_status: 'Completed',
      files: [
        {
          file_id: 'EM-KF-159827',
          upload_id: 'EM-KN-676289',
          file_name: 'policy_doc.pdf',
          status: 'completed',
          failure_reason: null,
        },
        {
          file_id: 'EM-KF-898192',
          upload_id: 'EM-KN-676289',
          file_name: 'restricted.pdf',
          status: 'failed',
          failure_reason: 'Content violates policy XYZ; Restricted classification',
        },
      ],
    };

    vi.mocked(globalThis.fetch).mockResolvedValue({
      ok: true,
      json: async () => payload,
    } as Response);

    const result = await getCollectionStatus(
      'EM-DS-282695',
      '3fa85f64-5717-4562-b3fc-2c963f66afa6',
    );

    expect(globalThis.fetch).toHaveBeenCalledWith(
      expect.stringMatching(
        /\/v1\/agents\/collections\/EM-DS-282695\/agents\/3fa85f64-5717-4562-b3fc-2c963f66afa6\/status$/,
      ),
      expect.objectContaining({ method: 'GET', credentials: 'include' }),
    );
    expect(result).toEqual(payload);
  });

  it('deleteCollectionFile DELETEs file path and accepts 204', async () => {
    vi.mocked(globalThis.fetch).mockResolvedValue({
      ok: false,
      status: 204,
      json: async () => ({}),
    } as Response);

    await expect(
      deleteCollectionFile('EM-DS-1', 'EM-KN-1', 'EM-KF-1'),
    ).resolves.toBeUndefined();

    expect(globalThis.fetch).toHaveBeenCalledWith(
      expect.stringMatching(
        /\/v1\/agents\/collections\/EM-DS-1\/uploads\/EM-KN-1\/files\/EM-KF-1$/,
      ),
      expect.objectContaining({ method: 'DELETE', credentials: 'include' }),
    );
  });

  it('deleteCollectionFile surfaces 401/400/500 detail', async () => {
    vi.mocked(globalThis.fetch).mockResolvedValue({
      ok: false,
      status: 401,
      statusText: 'Unauthorized',
      json: async () => ({ detail: 'Missing or invalid bearer token.' }),
    } as Response);

    await expect(
      deleteCollectionFile('EM-DS-1', 'EM-KN-1', 'EM-KF-1'),
    ).rejects.toThrow('Missing or invalid bearer token.');
  });
});
