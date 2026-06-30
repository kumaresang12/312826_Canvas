import { describe, expect, it } from 'vitest';

import type { VisualizationApiResponse } from '../../src/api/session-api';
import { getMarkdownFromVisualizationResponse } from '../../src/utils/getMarkdownFromVisualizationResponse';

describe('getMarkdownFromVisualizationResponse', () => {
  it('returns explicit empty save instead of raw_output fallback', () => {
    const response = {
      visualization_id: 'viz-1',
      visualization_type: 'markdown',
      data: {
        visualization_output: '',
        content: '',
      },
      raw_output: {
        step_output: '# Original journey output\n\nStill here',
      },
      created_at: '2026-01-01T00:00:00Z',
    } as VisualizationApiResponse;

    expect(getMarkdownFromVisualizationResponse(response)).toBe('');
  });

  it('still falls back to raw_output when only visualization_output is empty', () => {
    const response = {
      visualization_id: 'viz-2',
      visualization_type: 'markdown',
      data: {
        visualization_output: '',
      },
      raw_output: {
        step_output: 'Generated output',
      },
      created_at: '2026-01-01T00:00:00Z',
    } as VisualizationApiResponse;

    expect(getMarkdownFromVisualizationResponse(response)).toBe('Generated output');
  });

  it('falls back to raw_output when data has no markdown fields', () => {
    const response = {
      visualization_id: 'viz-3',
      visualization_type: 'markdown',
      data: {},
      raw_output: {
        step_output: 'Generated output',
      },
      created_at: '2026-01-01T00:00:00Z',
    } as VisualizationApiResponse;

    expect(getMarkdownFromVisualizationResponse(response)).toBe('Generated output');
  });

  it('prefers non-empty data content over raw_output', () => {
    const response = {
      visualization_id: 'viz-4',
      visualization_type: 'markdown',
      data: {
        visualization_output: 'Saved content',
      },
      raw_output: {
        step_output: 'Original output',
      },
      created_at: '2026-01-01T00:00:00Z',
    } as VisualizationApiResponse;

    expect(getMarkdownFromVisualizationResponse(response)).toBe('Saved content');
  });
});
