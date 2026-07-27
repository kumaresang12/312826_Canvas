import { create } from "zustand";

/**
 * Ephemeral (non-persisted) flag: live journey draft has is_draft=true.
 * Updated from bare GET/PUT /draft responses — not from View (?view=true) peeks.
 */
interface JourneyDraftDirtyStore {
  isDirty: boolean;
  setDirty: (dirty: boolean) => void;
}

export const useJourneyDraftDirtyStore = create<JourneyDraftDirtyStore>(
  (set) => ({
    isDirty: false,
    setDirty: (dirty) => set({ isDirty: dirty }),
  }),
);

/** Sync from a journey draft API payload (live / bare draft only). */
export function syncJourneyDraftDirtyFromResponse(
  data: { is_draft?: unknown } | null | undefined,
): void {
  useJourneyDraftDirtyStore.getState().setDirty(data?.is_draft === true);
}
