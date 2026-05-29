import { render, screen } from '@testing-library/react';

import ContextProductPill from '../../../src/components/brief/ContextProductPill';

// Plain-vitest assertions (no jest-dom matchers) so this suite is portable
// across whichever vitest config the runner picks up — Canvas's test setup
// loads jest-dom in some entrypoints but not the runner used by `pnpm test`.

describe('ContextProductPill (RIAI-4017)', () => {
  it('renders nothing when no contextProduct is supplied', () => {
    const { container } = render(<ContextProductPill contextProduct={null} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders nothing when contextProduct is undefined (pre-RIAI-4017 row)', () => {
    const { container } = render(<ContextProductPill contextProduct={undefined} />);
    expect(container.firstChild).toBeNull();
  });

  it('shows the pack name + version + exact-match chip on a most_specific stamp', () => {
    render(
      <ContextProductPill
        contextProduct={{
          productId: 'b70a5484-1111-4000-8000-000000000001',
          version: '1.0.0',
          name: 'BEING Skin UK-EN Spring Sustainability Campaign Context',
          brandId: '4590072f-d922-405c-aad9-d10513751d6b',
          marketId: 'd4cf77e7-cbf0-4db2-a00f-c9b41f9f4336',
          resolutionReason: 'most_specific',
        }}
      />,
    );

    expect(
      screen.queryByText('BEING Skin UK-EN Spring Sustainability Campaign Context'),
    ).not.toBeNull();
    expect(screen.queryByText('v1.0.0')).not.toBeNull();
    expect(screen.queryByText('exact match')).not.toBeNull();
  });

  it('renders wildcard chip when the pack matched via NULL on a requested dimension', () => {
    render(
      <ContextProductPill
        contextProduct={{
          productId: 'a3c303c7-2222-4000-8000-000000000002',
          version: '1.2.0',
          name: 'BEING Skin US-EN / UK-EN Always-On Context',
          resolutionReason: 'wildcard_match',
        }}
      />,
    );

    expect(screen.queryByText('wildcard')).not.toBeNull();
    expect(screen.queryByText('v1.2.0')).not.toBeNull();
  });

  it('uses role="group" so the aria-label is announced by assistive tech', () => {
    // Regression: plain <div aria-label="..."> isn't announced by most screen
    // readers — needs an explicit role or a semantic element. Copilot review
    // on PR #531.
    const { container } = render(
      <ContextProductPill
        contextProduct={{
          productId: 'a11y-test-0000-0000-0000-000000000001',
          version: '1.0.0',
          name: 'Some Pack',
          resolutionReason: 'most_specific',
        }}
      />,
    );

    const root = container.querySelector('[data-testid="context-product-pill"]');
    expect(root?.getAttribute('role')).toBe('group');
    expect(root?.getAttribute('aria-label')).toBe(
      'Context Product in use for this brief run',
    );
  });

  it('exposes productId as a title attribute for hover/copy audit access', () => {
    render(
      <ContextProductPill
        contextProduct={{
          productId: 'cafe1234-3333-4000-8000-000000000003',
          version: '0.9.0',
          name: 'Some Pack',
          resolutionReason: 'most_specific',
        }}
      />,
    );

    const nameEl = screen.getByText('Some Pack');
    expect(nameEl.getAttribute('title')).toBe('productId: cafe1234-3333-4000-8000-000000000003');
  });
});
