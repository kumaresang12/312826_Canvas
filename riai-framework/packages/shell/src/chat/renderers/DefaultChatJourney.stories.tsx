import type { Meta, StoryObj } from '@storybook/react';
import { DefaultChatJourney } from './DefaultChatJourney';
import type { ChatMessage, JourneyEvent } from '../contracts';
import { createEventChannel } from '../contracts';
import { createChatStore, type ChatTransport } from '../core';
import { createJourneyStore, journeyDetailsToFlowDocument, type JourneyApi } from '../journey';

/**
 * Visual catalog of the (placeholder) chat+journey renderer in each state.
 *
 * The point: because the renderer is DUMB (driven entirely by the two stores),
 * we can mount it with stores SEEDED to any state — no backend, no streaming.
 * Every canvas/chat state is previewable here. When the design team builds the
 * real Untitled UI skin (spec F5), these stories become their workbench and the
 * brains/contract don't change.
 */

// build a fresh store pair with inert collaborators (no live backend)
function makeStores() {
  const channel = createEventChannel<JourneyEvent>();
  const noopTransport: ChatTransport = { send: () => ({ cancel: () => {} }) };
  const idleApi: JourneyApi = { getJourneyDetails: () => new Promise(() => {}) };
  return {
    chat: createChatStore({ sessionId: 'story', channel, transport: noopTransport }),
    journey: createJourneyStore({ channel, api: idleApi }),
  };
}

const cannedDoc = journeyDetailsToFlowDocument({
  journey_id: 'demo',
  journey_title: 'Cloud Migration Strategy',
  phases: [
    { phase_id: 'p1', title: 'Assess', order: 0 },
    { phase_id: 'p2', title: 'Plan', order: 1 },
    { phase_id: 'p3', title: 'Migrate', order: 2 },
  ],
  steps: [
    { step_id: 's1', step_name: 'Inventory workloads', phase_id: 'p1', definition_status: 'defined' },
    { step_id: 's2', step_name: 'Assess dependencies', phase_id: 'p1', prerequisite_step_id: 's1', definition_status: 'defined' },
    { step_id: 's3', step_name: 'Design target architecture', phase_id: 'p2', prerequisite_step_id: 's2', definition_status: 'defined' },
    { step_id: 's4', step_name: 'Build landing zone', phase_id: 'p3', prerequisite_step_id: 's3', definition_status: 'draft' },
    { step_id: 's5', step_name: 'Cutover & validate', phase_id: 'p3', prerequisite_step_id: 's4', definition_status: 'draft' },
  ],
});

const flowMessages: ChatMessage[] = [
  { id: 'u1', role: 'user', parts: [{ kind: 'text', text: 'Build me a migration journey' }], createdAt: 1 },
  {
    id: 'a1',
    role: 'assistant',
    parts: [
      { kind: 'text', text: "I've drafted a strategy journey and opened it on the canvas. Refine any phase from here." },
      { kind: 'link', url: '#', label: 'Open journey' },
    ],
    createdAt: 2,
  },
];

const meta: Meta<typeof DefaultChatJourney> = {
  title: 'Chat Journey/Default UI/States',
  component: DefaultChatJourney,
  tags: ['autodocs'],
};
export default meta;

type Story = StoryObj<typeof DefaultChatJourney>;

export const Empty: Story = {
  render: () => <DefaultChatJourney {...makeStores()} />,
};

export const Loading: Story = {
  render: () => {
    const s = makeStores();
    s.journey.setState({ loading: true });
    return <DefaultChatJourney {...s} />;
  },
};

export const JourneyFlow: Story = {
  render: () => {
    const s = makeStores();
    s.journey.setState({ mode: 'flow', document: cannedDoc, loading: false });
    s.chat.setState({ messages: flowMessages });
    return <DefaultChatJourney {...s} />;
  },
};

export const AskMode: Story = {
  render: () => {
    const s = makeStores();
    s.journey.setState({
      mode: 'ask',
      askDoc: {
        title: 'Explainer',
        markdown: '## Summary\n\nAn ask-mode answer rendered on the canvas as a document rather than a graph.\n\n- Reuses the same chat→canvas seam\n- The canvas just chose a different view for this event type',
      },
    });
    s.chat.setState({
      messages: [
        { id: 'u1', role: 'user', parts: [{ kind: 'text', text: 'Explain the architecture' }], createdAt: 1 },
        { id: 'a1', role: 'assistant', parts: [{ kind: 'text', text: "I've put an explainer on the canvas." }], createdAt: 2 },
      ],
    });
    return <DefaultChatJourney {...s} />;
  },
};
