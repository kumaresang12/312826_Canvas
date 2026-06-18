import type { ComponentType } from 'react';
import type { ChatStore } from '../core';
import type { JourneyStore } from '../journey';

/**
 * The renderer contract. A renderer is a dumb skin: it receives the two store
 * hooks (the brains) and only reads state / calls actions. The default
 * renderer ships with the shell; a consumer can pass their own to ChatJourney
 * to reskin completely.
 */
export interface ChatJourneyRendererProps {
  chat: ChatStore;
  journey: JourneyStore;
}

export type ChatJourneyRenderer = ComponentType<ChatJourneyRendererProps>;
