import type { Preview } from '@storybook/react';

/**
 * The chat renderers fill their container (height: 100%), so give every story a
 * tall frame to render into. When the design team replaces the placeholder
 * renderer with the canvas-ui/Untitled UI skin (spec F5), wrap the story in
 * @riai/canvas-ui's ThemeProvider here so tokens resolve — the placeholder uses
 * inline styles and needs no theme.
 */
const preview: Preview = {
  decorators: [
    (Story) => (
      <div style={{ height: '80vh', border: '1px solid #e4e7ec', borderRadius: 8, overflow: 'hidden' }}>
        <Story />
      </div>
    ),
  ],
  parameters: {
    layout: 'fullscreen',
    // Read top-to-bottom as a consumer journey: what you get out of the box,
    // then how to override it.
    options: {
      storySort: {
        order: ['Chat Journey', ['Default UI', ['Playground', 'States'], 'Custom UI']],
      },
    },
  },
};

export default preview;
