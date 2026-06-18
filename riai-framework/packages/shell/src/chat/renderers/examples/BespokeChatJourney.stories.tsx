import type { Meta, StoryObj } from '@storybook/react';
import { ChatJourney } from '../../ChatJourney';
import { BespokeChatJourney } from './BespokeChatJourney';

/**
 * **Custom UI — bring your own renderer.**
 *
 * Out of the box you get the default skin (see *Default UI*). To reskin
 * completely, pass your own `renderer` to `<ChatJourney>`:
 *
 * ```tsx
 * import { ChatJourney } from '@riai/canvas-shell/chat';
 * import { MyRenderer } from './MyRenderer'; // receives { chat, journey }
 *
 * <ChatJourney backend={{ baseUrl, token }} chatId={id} renderer={MyRenderer} />
 * ```
 *
 * The renderer receives the same headless `chat` + `journey` stores the default
 * uses — so you reuse 100% of the behaviour and own 100% of the pixels. The
 * example below shares zero styling with the default skin. Type a prompt and
 * watch it react live, exactly like the default.
 *
 * Override surface available today: **the whole renderer** (this). Token-level
 * and per-component overrides arrive with the `@riai/canvas-ui` design system (F5).
 */
const meta: Meta<typeof ChatJourney> = {
  title: 'Chat Journey/Custom UI',
  component: ChatJourney,
  tags: ['autodocs'],
};
export default meta;

type Story = StoryObj<typeof ChatJourney>;

export const BringYourOwnRenderer: Story = {
  name: 'Bring Your Own Renderer',
  render: () => (
    <ChatJourney
      backend={{ baseUrl: 'https://mock.riai.local' }}
      chatId="storybook-custom"
      renderer={BespokeChatJourney}
    />
  ),
};
