/**
 * `@riai/canvas-shell/chat` — the STANDALONE subpath export.
 *
 * Everything reachable from here is host-free: importing it pulls in the chat
 * feature and its brains, but NOT the router/auth host (that lives behind the
 * package's '.' entry). This is the entry an external integrator uses to embed
 * chat in their own app. The `chat/** ↛ host/**` boundary lint (F4) guarantees
 * this stays true.
 */

// the easy path — drop-in component
export { ChatJourney } from './ChatJourney';
export type { ChatJourneyProps } from './ChatJourney';

// the power path — headless brains for consumers who bring their own UI
export { createChatStore, chatReducer, initialSession } from './core';
export type { ChatStore, ChatStoreState, ChatStoreDeps, ChatTransport, SendInput } from './core';
export {
  createJourneyStore,
  stepsToFlowDocument,
  journeyDetailsToFlowDocument,
  normalizeFlowDocument,
  validateFlow,
  groupByPhase,
} from './journey';
export type {
  JourneyStore,
  JourneyStoreState,
  JourneyApi,
  CanvasMode,
  JourneyDetailsResponse,
  PhaseGroup,
} from './journey';

// the backend client + renderer contract
export { createRiaiBackend, planReply } from './backend';
export type { RiaiBackendConfig, RiaiBackend } from './backend';
export { DefaultChatJourney } from './renderers/DefaultChatJourney';
export type { ChatJourneyRenderer, ChatJourneyRendererProps } from './renderers/types';

// domain + channel
export { createEventChannel } from './contracts';
export type {
  ChatMessage,
  MessagePart,
  MessageRole,
  StrategyFlowDocument,
  FlowPhase,
  FlowStep,
  FlowEdge,
  RawStep,
  JourneyEvent,
  JourneyEventType,
  JourneyChannel,
} from './contracts';
export type { EventChannel } from '@riai/canvas-contracts';
