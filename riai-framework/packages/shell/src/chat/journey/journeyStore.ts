/**
 * chat/journey — the canvas brain. Subscribes to the channel and turns typed
 * events into canvas state. The 'chat decides THAT, API decides WHAT' rule is
 * visible here: journey_created triggers a FETCH via the injected api port.
 */
import { create, type StoreApi, type UseBoundStore } from 'zustand';
import type { JourneyChannel, StrategyFlowDocument } from '../contracts';
import { stepsToFlowDocument } from './fromSteps';
import { journeyDetailsToFlowDocument, type JourneyDetailsResponse } from './fromApi';

/** The port the canvas brain needs to fetch authoritative journey content. */
export interface JourneyApi {
  getJourneyDetails(journeyId: string): Promise<JourneyDetailsResponse>;
}

export type CanvasMode = 'empty' | 'flow' | 'ask';

export interface JourneyStoreState {
  mode: CanvasMode;
  document: StrategyFlowDocument | null;
  askDoc: { title: string; markdown: string } | null;
  loading: boolean;
  reset: () => void;
}

export interface JourneyStoreDeps {
  channel: JourneyChannel;
  api: JourneyApi;
}

export type JourneyStore = UseBoundStore<StoreApi<JourneyStoreState>>;

export function createJourneyStore(deps: JourneyStoreDeps): JourneyStore {
  const store = create<JourneyStoreState>((set) => ({
    mode: 'empty',
    document: null,
    askDoc: null,
    loading: false,
    reset: () => set({ mode: 'empty', document: null, askDoc: null, loading: false }),
  }));

  deps.channel.subscribe((event) => {
    switch (event.type) {
      case 'steps_detected':
        store.setState({ mode: 'flow', document: stepsToFlowDocument(event.steps), askDoc: null });
        break;
      case 'journey_created':
        store.setState({ loading: true });
        deps.api
          .getJourneyDetails(event.journeyId)
          .then((res) => store.setState({ mode: 'flow', document: journeyDetailsToFlowDocument(res), askDoc: null, loading: false }))
          .catch(() => store.setState({ loading: false }));
        break;
      case 'ask_mode_context':
        store.setState({ mode: 'ask', askDoc: { title: event.title, markdown: event.markdown } });
        break;
    }
  });

  return store;
}
