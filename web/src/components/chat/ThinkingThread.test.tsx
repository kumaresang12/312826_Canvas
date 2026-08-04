import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const { translate } = vi.hoisted(() => ({
  translate: vi.fn((key: string) =>
    key === 'thinkingThread.sources' ? 'Sources' : key,
  ),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: translate }),
}));

import ThinkingThread from './ThinkingThread';

describe('ThinkingThread', () => {
  it('resolves source labels with an explicit dot separator', () => {
    render(
      <ThinkingThread
        entries={[
          {
            kind: 'journey_source',
            subject: 'Sources',
            content: '',
          },
        ]}
      />,
    );

    expect(screen.getByText('Sources')).toBeTruthy();
    expect(translate).toHaveBeenCalledWith('thinkingThread.sources', {
      keySeparator: '.',
    });
  });
});
