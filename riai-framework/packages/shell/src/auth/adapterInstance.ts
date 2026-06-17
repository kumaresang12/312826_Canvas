import type { AuthAdapter } from '@riai/canvas-contracts';

let instance: AuthAdapter | null = null;

export const setAdapter = (adapter: AuthAdapter | null): void => {
  instance = adapter;
};

export const getAdapterInstance = (): AuthAdapter | null => instance;
