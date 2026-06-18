import type { Meta, StoryObj } from '@storybook/react';
import { ChatJourney } from './ChatJourney';

/**
 * Interactive playground — the full standalone facade wired to the mock RIAI
 * backend. Type a prompt and watch the canvas react live:
 *   - "build me a migration journey" → journey_created → canvas fetches + renders the flow
 *   - "what are the steps?"          → steps_detected → inline preview flow
 *   - "explain the architecture"     → ask_mode_context → markdown on the canvas
 *
 * This is exactly how an external integrator embeds it: just backend + chatId.
 * The default skin ships out of the box — no renderer prop needed.
 */
const meta: Meta<typeof ChatJourney> = {
  title: 'Chat Journey/Default UI',
  component: ChatJourney,
  tags: ['autodocs'],
  args: {
    backend: { baseUrl: 'https://mock.riai.local' },
    chatId: 'storybook-session',
  },
};
export default meta;

type Story = StoryObj<typeof ChatJourney>;

export const Playground: Story = {};
