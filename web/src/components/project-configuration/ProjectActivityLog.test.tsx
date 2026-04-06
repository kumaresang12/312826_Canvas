import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ProjectActivityLog from './ProjectActivityLog';

const mockGetAuditLog = vi.fn();

vi.mock('../../api/session-api', () => ({
  useGetAuditLog: () => mockGetAuditLog,
}));

describe('ProjectActivityLog', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-04-03T12:00:00.000Z'));
    mockGetAuditLog.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('filters activity entries by the applied date range', async () => {
    mockGetAuditLog.mockResolvedValue([
      {
        id: '1',
        event_type: 'project_updated',
        event_version: '1',
        tenant_id: 'tenant-1',
        user_id: 'user-1',
        username: 'Alex',
        resource_type: 'project',
        resource_id: 'project-1',
        project_id: 'project-1',
        journey_id: null,
        step_id: null,
        event_data: { message: 'Included entry' },
        occurred_at: '2026-04-02T10:00:00.000Z',
        recorded_at: '2026-04-02T10:00:00.000Z',
        classification: 'internal',
        trace_id: null,
        request_id: null,
      },
      {
        id: '2',
        event_type: 'project_updated',
        event_version: '1',
        tenant_id: 'tenant-1',
        user_id: 'user-2',
        username: 'Jordan',
        resource_type: 'project',
        resource_id: 'project-1',
        project_id: 'project-1',
        journey_id: null,
        step_id: null,
        event_data: { message: 'Excluded entry' },
        occurred_at: '2026-04-04T10:00:00.000Z',
        recorded_at: '2026-04-04T10:00:00.000Z',
        classification: 'internal',
        trace_id: null,
        request_id: null,
      },
    ]);

    render(<ProjectActivityLog projectId="project-1" />);

    await screen.findByText('Included entry');
    expect(screen.getByText('Excluded entry')).toBeTruthy();

    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Filter by date' }));
    await user.click(screen.getByRole('button', { name: 'Sunday, March 29, 2026' }));
    await user.click(screen.getByRole('button', { name: 'Friday, April 3, 2026' }));
    await user.click(screen.getByRole('button', { name: 'Apply Filter' }));

    await waitFor(() => {
      expect(screen.getByText('Included entry')).toBeTruthy();
      expect(screen.queryByText('Excluded entry')).toBeNull();
    });
  });
});