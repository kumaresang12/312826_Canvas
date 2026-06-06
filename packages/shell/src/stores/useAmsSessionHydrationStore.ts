import { create } from "zustand";
import type { JourneyStepStatusFromApi } from "../api/session-api";

export interface AmsHydrationRequest {
  chatSessionId: string;
  journeyId?: string | null;
  projectId?: string | null;
  journeyStepStatuses?: JourneyStepStatusFromApi[] | null;
}

interface AmsSessionHydrationStore {
  request: AmsHydrationRequest | null;
  requestId: number;
  requestSessionHydration: (request: AmsHydrationRequest) => void;
}

export const useAmsSessionHydrationStore = create<AmsSessionHydrationStore>((set) => ({
  request: null,
  requestId: 0,
  requestSessionHydration: (request) =>
    set((state) => ({
      request,
      requestId: state.requestId + 1,
    })),
}));
