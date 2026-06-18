import { describe, it, expect } from 'vitest';
import { createJourneyStore, type JourneyApi } from './journeyStore';
import { createEventChannel } from '../contracts';
import type { JourneyEvent } from '../contracts';
import type { JourneyDetailsResponse } from './fromApi';

const newChannel = () => createEventChannel<JourneyEvent>();

const apiResponse: JourneyDetailsResponse = {
  journey_id: 'journey-demo-1',
  journey_title: 'Canned',
  phases: [{ phase_id: 'p1', title: 'Phase 1', order: 0 }],
  steps: [{ step_id: 's1', step_name: 'Step one', phase_id: 'p1' }],
};
const fakeApi: JourneyApi = { getJourneyDetails: () => Promise.resolve(apiResponse) };

describe('journeyStore (channel → canvas state)', () => {
  it('builds a preview flow synchronously on steps_detected (inline data)', () => {
    const channel = newChannel();
    const store = createJourneyStore({ channel, api: fakeApi });
    channel.publish({
      type: 'steps_detected',
      chatSessionId: 's1',
      steps: [
        { stepNo: 1, stepName: 'One' },
        { stepNo: 2, stepName: 'Two', prerequisite: 'Step: 1' },
      ],
    });
    expect(store.getState().mode).toBe('flow');
    expect(store.getState().document?.steps).toHaveLength(2);
  });

  it('FETCHES authoritative content on journey_created (id only)', async () => {
    const channel = newChannel();
    const store = createJourneyStore({ channel, api: fakeApi });
    channel.publish({ type: 'journey_created', chatSessionId: 's1', journeyId: 'journey-demo-1' });
    expect(store.getState().loading).toBe(true);
    await Promise.resolve();
    await Promise.resolve();
    expect(store.getState().loading).toBe(false);
    expect(store.getState().mode).toBe('flow');
    expect(store.getState().document?.title).toBe('Canned');
  });

  it('switches to a markdown document view on ask_mode_context', () => {
    const channel = newChannel();
    const store = createJourneyStore({ channel, api: fakeApi });
    channel.publish({ type: 'ask_mode_context', chatSessionId: 's1', title: 'T', markdown: '# Hi' });
    expect(store.getState().mode).toBe('ask');
    expect(store.getState().askDoc).toEqual({ title: 'T', markdown: '# Hi' });
  });
});
