import { describe, it, expect } from 'vitest';
import { planReply } from './backend';

describe('planReply (RIAI backend reply/directive planning)', () => {
  it('routes journey/plan asks to the authoritative journey_created path', () => {
    const plan = planReply('Build me a migration journey');
    expect(plan.directive).toEqual({ type: 'journey_created', journeyId: 'journey-demo-1' });
  });

  it('routes step asks to the lightweight steps_detected preview path', () => {
    const plan = planReply('what are the steps?');
    expect(plan.directive?.type).toBe('steps_detected');
    if (plan.directive?.type === 'steps_detected') {
      expect(plan.directive.steps).toHaveLength(4);
      expect(plan.directive.steps[1].prerequisite).toBe('Step: 1');
    }
  });

  it('routes explain asks to ask_mode_context (markdown on canvas)', () => {
    expect(planReply('explain the architecture').directive?.type).toBe('ask_mode_context');
  });

  it('emits no directive for small talk', () => {
    expect(planReply('hello there').directive).toBeUndefined();
  });
});
