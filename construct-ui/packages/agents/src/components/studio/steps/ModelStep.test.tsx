import React, { useState } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import { ModelStep } from './ModelStep';
import { INITIAL_STUDIO_FORM_STATE, type StudioFormState } from '../../../types/studio';

vi.mock('@riai/canvas-ui', () => ({
  Input: ({
    label,
    value,
    onChange,
    hint,
    'aria-label': ariaLabel,
  }: {
    label?: string;
    value?: string;
    onChange?: (v: string) => void;
    hint?: string;
    'aria-label'?: string;
  }) => (
    <label>
      {label}
      <input
        aria-label={ariaLabel ?? label}
        value={value ?? ''}
        onChange={(e) => onChange?.(e.target.value)}
      />
      {hint ? <span>{hint}</span> : null}
    </label>
  ),
  Select: ({
    label,
    placeholder,
    selectedKey,
    onSelectionChange,
    hint,
    'aria-label': ariaLabel,
    items,
    children,
  }: {
    label?: string;
    placeholder?: string;
    selectedKey?: string | number | null;
    onSelectionChange?: (key: string | number | null) => void;
    hint?: string;
    'aria-label'?: string;
    items?: { id: string | number; label?: string }[];
    children?: (item: { id: string | number; label?: string }) => React.ReactNode;
  }) => (
    <label>
      {label}
      <select
        aria-label={ariaLabel ?? label}
        value={selectedKey == null ? '' : String(selectedKey)}
        onChange={(e) => onSelectionChange?.(e.target.value === '' ? null : e.target.value)}
      >
        <option value="">{placeholder}</option>
        {(items ?? []).map((item) => (
          <React.Fragment key={String(item.id)}>{children?.(item)}</React.Fragment>
        ))}
      </select>
      {hint ? <span>{hint}</span> : null}
    </label>
  ),
  SelectItem: ({ id, label }: { id: string | number; label?: string }) => (
    <option value={String(id)}>{label}</option>
  ),
}));

function ModelStepHarness() {
  const [form, setForm] = useState<StudioFormState>(INITIAL_STUDIO_FORM_STATE);
  return <ModelStep state={form} onStateChange={setForm} />;
}

describe('ModelStep', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    globalThis.fetch = vi.fn();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('loads primary/fallback options from GET /v1/ih-models', async () => {
    vi.mocked(globalThis.fetch).mockResolvedValue({
      ok: true,
      json: async () => ({
        object: 'list',
        data: [
          { id: 'bedrock-claude-haiku-4-5', label: 'Claude Haiku 4.5' },
          { id: 'bedrock-claude-sonnet-4-6', label: 'Claude Sonnet 4.6' },
        ],
      }),
    } as Response);

    render(<ModelStepHarness />);

    await waitFor(() => {
      expect(globalThis.fetch).toHaveBeenCalledWith(
        expect.stringMatching(/\/v1\/ih-models$/),
        expect.objectContaining({ method: 'GET', credentials: 'include' }),
      );
    });

    const primary = await screen.findByLabelText(/^Primary model/);
    const fallback = screen.getByLabelText(/^Fallback model/);

    await waitFor(() => {
      expect(primary).toHaveValue('bedrock-claude-haiku-4-5');
      expect(fallback).toHaveValue('bedrock-claude-sonnet-4-6');
    });

    expect(within(primary).getByRole('option', { name: 'Claude Haiku 4.5' })).toBeInTheDocument();
    expect(within(primary).getByRole('option', { name: 'Claude Sonnet 4.6' })).toBeInTheDocument();
  });

  it('shows an error when IH models fail to load', async () => {
    vi.mocked(globalThis.fetch).mockResolvedValue({
      ok: false,
      status: 500,
      statusText: 'Error',
      json: async () => ({ detail: 'boom' }),
    } as Response);

    render(<ModelStepHarness />);

    expect(await screen.findByTestId('studio-models-error')).toHaveTextContent(/boom/);
  });
});
