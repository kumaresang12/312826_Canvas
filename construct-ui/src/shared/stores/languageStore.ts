import { create } from 'zustand';
import type { LanguageOption } from '../../api/localisation';

interface LanguageStore {
  options: LanguageOption[];
  setOptions: (options: LanguageOption[]) => void;
}

export const useLanguageStore = create<LanguageStore>((set) => ({
  options: [],
  setOptions: (options) => set({ options }),
}));
