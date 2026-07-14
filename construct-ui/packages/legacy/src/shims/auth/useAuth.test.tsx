import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';

import { useAuth } from './useAuth';

function Probe() {
  const auth = useAuth();
  return <div>{auth.status}</div>;
}

describe('legacy useAuth shim', () => {
  it('returns a safe fallback when no provider is mounted', () => {
    render(<Probe />);

    expect(screen.getByText('loading')).toBeInTheDocument();
  });
});