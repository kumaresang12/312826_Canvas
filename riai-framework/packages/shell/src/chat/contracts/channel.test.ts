import { describe, it, expect, vi } from 'vitest';
import { createEventChannel } from './channel';
import type { JourneyEvent } from './events';

describe('createEventChannel (the typed seam)', () => {
  it('delivers published events to every subscriber', () => {
    const channel = createEventChannel<JourneyEvent>();
    const a = vi.fn();
    const b = vi.fn();
    channel.subscribe(a);
    channel.subscribe(b);

    const event: JourneyEvent = { type: 'journey_created', chatSessionId: 's1', journeyId: 'j1' };
    channel.publish(event);

    expect(a).toHaveBeenCalledWith(event);
    expect(b).toHaveBeenCalledWith(event);
  });

  it('stops delivering after unsubscribe', () => {
    const channel = createEventChannel<JourneyEvent>();
    const handler = vi.fn();
    const unsubscribe = channel.subscribe(handler);

    channel.publish({ type: 'steps_detected', chatSessionId: 's1', steps: [] });
    unsubscribe();
    channel.publish({ type: 'steps_detected', chatSessionId: 's1', steps: [] });

    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('is safe when a handler unsubscribes during dispatch', () => {
    const channel = createEventChannel<JourneyEvent>();
    const calls: string[] = [];
    const unsub1 = channel.subscribe(() => {
      calls.push('one');
      unsub1();
    });
    channel.subscribe(() => calls.push('two'));

    channel.publish({ type: 'ask_mode_context', chatSessionId: 's1', title: 't', markdown: '# h' });

    expect(calls).toEqual(['one', 'two']);
  });
});
