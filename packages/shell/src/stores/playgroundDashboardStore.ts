import { create } from 'zustand';

/**
 * Playground-only: show MarketplaceDashboard in the main canvas at full width (same as /home/dashboard),
 * not in the right chat column.
 */
type PlaygroundDashboardState = {
  isOpen: boolean;
  open: () => void;
  close: () => void;
  toggle: () => void;
  defaultAgent: string;
  agentList: string[];
  setListAgent: (a: string[]) => void;
};

export const usePlaygroundDashboardStore = create<PlaygroundDashboardState>((set, get) => ({
  isOpen: false,
  defaultAgent: "Auto",
  agentList:[],
  open: () => set({ isOpen: true }),
  close: () => set({ isOpen: false }),
  toggle: () => set({ isOpen: !get().isOpen }),
  setListAgent:(a) => set({ agentList: a }),
}));
