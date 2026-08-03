import React, { useState } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { KnowledgeUploadZone } from './KnowledgeUploadZone';
import type { StudioKnowledgeFile } from '../../types/studio';
import type { KnowledgeCollectionMeta } from '../../hooks/useKnowledgeUpload';

vi.mock('../../api/knowledgeCollection', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/knowledgeCollection')>();
  const statusPayload = {
    agent_id: 'agent-1',
    collection_id: 'EM-DS-1',
    collection_status: 'Completed',
    files: [
      {
        file_id: 'EM-KF-1',
        upload_id: 'EM-KN-1',
        file_name: 'runbook.pdf',
        status: 'completed',
        failure_reason: null,
      },
    ],
  };
  return {
    ...actual,
    uploadKnowledgeFiles: vi.fn(async ({ files }: { files: File[] }) => ({
      collection_id: 'EM-DS-1',
      upload_id: 'EM-KN-1',
      agent_id: 'agent-1',
      collection_status: 'Completed',
      bucket: 'riai-artifacts',
      files: files.map((file, index) => ({
        file_name: file.name,
        object_path: `agents/x/${file.name}`,
        size: file.size,
        content_type: file.type || 'application/pdf',
        file_id: `EM-KF-${index + 1}`,
        status: 'Draft',
        failure_reason: null,
      })),
      supportsCollectionApis: true,
      // Simulates immediate GET .../status after upload 200
      polled_status: {
        ...statusPayload,
        files: files.map((file, index) => ({
          file_id: `EM-KF-${index + 1}`,
          upload_id: 'EM-KN-1',
          file_name: file.name,
          status: 'completed',
          failure_reason: null,
        })),
      },
      status_error: null,
    })),
    getCollectionStatus: vi.fn(async () => statusPayload),
    deleteCollectionFile: vi.fn(async () => undefined),
  };
});

import {
  uploadKnowledgeFiles,
  getCollectionStatus,
  deleteCollectionFile,
} from '../../api/knowledgeCollection';

function Harness() {
  const [files, setFiles] = useState<StudioKnowledgeFile[]>([]);
  const [collection, setCollection] = useState<KnowledgeCollectionMeta>({
    collectionId: null,
    uploadId: null,
    collectionStatus: null,
  });

  return (
    <KnowledgeUploadZone
      files={files}
      onChange={setFiles}
      agentId="agent-1"
      agentName="Support Copilot"
      collection={collection}
      onCollectionChange={setCollection}
    />
  );
}

describe('KnowledgeUploadZone', () => {
  beforeEach(() => {
    vi.mocked(uploadKnowledgeFiles).mockClear();
    vi.mocked(getCollectionStatus).mockClear();
    vi.mocked(deleteCollectionFile).mockClear();
  });

  it('shows EM-admin table columns after upload', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(['doc'], 'runbook.pdf', { type: 'application/pdf' });
    await user.upload(input, file);

    await waitFor(() => {
      expect(uploadKnowledgeFiles).toHaveBeenCalled();
    });
    // Status is polled inside uploadKnowledgeFiles (mocked via polled_status), not a separate hook call.
    expect(getCollectionStatus).not.toHaveBeenCalled();

    const table = await screen.findByTestId('studio-knowledge-files-table');
    expect(within(table).getByRole('columnheader', { name: 'Name' })).toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: 'Status' })).toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: 'Size' })).toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: 'Refresh' })).toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: 'Type' })).toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: 'Action' })).toBeInTheDocument();

    expect(await screen.findByText('runbook.pdf')).toBeInTheDocument();
    expect(await screen.findByTestId('studio-knowledge-file-success')).toBeInTheDocument();
    expect(
      within(screen.getByTestId('studio-knowledge-file-success')).getByText('completed'),
    ).toBeInTheDocument();
    expect(
      within(screen.getByTestId('studio-knowledge-file-success')).getByText('Document'),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText('Search by name')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('All Status')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('All refresh')).not.toBeInTheDocument();
    expect(screen.getByTestId('studio-knowledge-refresh')).toHaveTextContent('Refresh');
    expect(screen.getByTestId('studio-knowledge-refresh')).not.toBeDisabled();
  });

  it('refreshes collection status via cloud action and maps completed', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    await user.upload(input, new File(['doc'], 'runbook.pdf', { type: 'application/pdf' }));
    await screen.findByTestId('studio-knowledge-file-success');

    const refreshBtn = screen.getByTestId('studio-knowledge-refresh');
    expect(refreshBtn).not.toBeDisabled();

    vi.mocked(getCollectionStatus).mockClear();
    await user.click(refreshBtn);

    await waitFor(() => {
      expect(getCollectionStatus).toHaveBeenCalledWith('EM-DS-1', 'agent-1');
    });
    expect(await screen.findByTestId('studio-knowledge-file-success')).toBeInTheDocument();
    expect(
      within(screen.getByTestId('studio-knowledge-file-success')).getByText('completed'),
    ).toBeInTheDocument();
  });

  it('deletes a file via trash action', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    await user.upload(input, new File(['doc'], 'runbook.pdf', { type: 'application/pdf' }));
    await screen.findByText('runbook.pdf');

    await user.click(screen.getByLabelText('Remove runbook.pdf'));

    await waitFor(() => {
      expect(deleteCollectionFile).toHaveBeenCalledWith('EM-DS-1', 'EM-KN-1', 'EM-KF-1');
    });
    expect(screen.queryByText('runbook.pdf')).not.toBeInTheDocument();
  });

  it('keeps the row and shows error when DELETE fails', async () => {
    vi.mocked(deleteCollectionFile).mockRejectedValueOnce(
      new Error('Collection file deletion failed.'),
    );
    const user = userEvent.setup();
    render(<Harness />);

    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    await user.upload(input, new File(['doc'], 'keep.pdf', { type: 'application/pdf' }));
    await screen.findByText('keep.pdf');

    await user.click(screen.getByLabelText('Remove keep.pdf'));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Collection file deletion failed.',
    );
    expect(screen.getByText('keep.pdf')).toBeInTheDocument();
  });

  it('shows error status when upload fails', async () => {
    vi.mocked(uploadKnowledgeFiles).mockRejectedValueOnce(
      new Error('Knowledge file upload failed.'),
    );
    const user = userEvent.setup();
    render(<Harness />);

    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    await user.upload(input, new File(['x'], 'bad.pdf', { type: 'application/pdf' }));

    expect(await screen.findByTestId('studio-knowledge-file-error')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Knowledge file upload failed.');
    expect(
      within(screen.getByTestId('studio-knowledge-file-error')).getByText(
        'Knowledge file upload failed.',
      ),
    ).toBeInTheDocument();
  });
});
