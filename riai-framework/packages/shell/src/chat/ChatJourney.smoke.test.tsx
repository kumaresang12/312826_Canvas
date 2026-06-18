import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ChatJourney } from './index';

/**
 * Standalone-embed smoke test (F8).
 *
 * Renders <ChatJourney /> straight from the public chat entry with NO host, NO
 * router, NO providers — exactly how an external integrator embeds it. If it
 * mounts and shows the default skin, the standalone path works end to end.
 */
describe('ChatJourney standalone embed', () => {
  it('mounts from @riai/canvas-shell/chat with no host wrapper and renders the default skin', () => {
    render(<ChatJourney backend={{ baseUrl: 'https://api.test' }} chatId="smoke-1" />);
    expect(screen.getByText('Assistant')).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/message the assistant/i)).toBeInTheDocument();
  });
});
