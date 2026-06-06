import '@testing-library/jest-dom';
import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';

import { StepProgressEffects } from '../../src/components/StepProgressEffects';
import { useStepProgressStore } from '../../src/stores/stepProgressStore';
import { useCanvasRuntimeStore } from '../../src/stores/useCanvasRuntimeStore';

describe('StepProgressEffects chat scoping', () => {
  beforeEach(() => {
    useCanvasRuntimeStore.getState().resetRuntime();
    useStepProgressStore.getState().resetProgress();
  });

  it('applies llm-system-event updates for active chat', () => {
    useCanvasRuntimeStore.getState().setActiveChatId('chat-active');

    render(
      <StepProgressEffects>
        <div>test</div>
      </StepProgressEffects>
    );

    window.dispatchEvent(
      new CustomEvent('llm-system-event', {
        detail: {
          event: 'step_1_started',
          chatSessionId: 'chat-active',
          step_uuid: '123e4567-e89b-12d3-a456-426614174000',
        },
      })
    );

    const state = useStepProgressStore.getState();
    expect(state.startedSteps).toContain('step-1');
    expect(state.currentStartedStepKey).toBe('step-1');
    expect(state.currentStepId).toBe('123e4567-e89b-12d3-a456-426614174000');
  });

  it('ignores llm-system-event updates from non-active chat', () => {
    useCanvasRuntimeStore.getState().setActiveChatId('chat-a');

    render(
      <StepProgressEffects>
        <div>test</div>
      </StepProgressEffects>
    );

    window.dispatchEvent(
      new CustomEvent('llm-system-event', {
        detail: {
          event: 'step_2_started',
          chatSessionId: 'chat-b',
          step_uuid: '123e4567-e89b-12d3-a456-426614174111',
        },
      })
    );

    const state = useStepProgressStore.getState();
    expect(state.startedSteps).toEqual([]);
    expect(state.currentStartedStepKey).toBeNull();
    expect(state.currentStepId).toBeNull();
  });
});
