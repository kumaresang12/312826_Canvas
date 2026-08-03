import { describe, it, expect } from 'vitest';
import { applyCollectionStatusToFiles } from './useKnowledgeUpload';
import { knowledgeFileStatusLabel, type StudioKnowledgeFile } from '../types/studio';

describe('applyCollectionStatusToFiles', () => {
  it('maps completed and failed files from GET collection status', () => {
    const files: StudioKnowledgeFile[] = [
      {
        id: 'local-1',
        name: 'policy_doc.pdf',
        size: 10,
        status: 'processing',
        file_id: 'EM-KF-159827',
        collection_id: 'EM-DS-282695',
      },
      {
        id: 'local-2',
        name: 'restricted.pdf',
        size: 12,
        status: 'processing',
        file_id: 'EM-KF-898192',
        collection_id: 'EM-DS-282695',
      },
    ];

    const updated = applyCollectionStatusToFiles(files, {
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
    });

    expect(updated[0]).toMatchObject({
      status: 'success',
      upload_id: 'EM-KN-676289',
      apiStatus: 'completed',
    });
    expect(updated[1]).toMatchObject({
      status: 'error',
      upload_id: 'EM-KN-676289',
      apiStatus: 'failed',
      errorMessage: 'Content violates policy XYZ; Restricted classification',
    });
    expect(knowledgeFileStatusLabel(updated[0])).toBe('completed');
    expect(knowledgeFileStatusLabel(updated[1])).toBe('failed');
  });
});
