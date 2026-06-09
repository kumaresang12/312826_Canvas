import type { AuthAdapter } from '@canvas/contracts';

let instance: AuthAdapter | null = null;

export const setAdapter = (adapter: AuthAdapter | null): void => {
  instance = adapter;
};

export const getAdapterInstance = (): AuthAdapter | null => instance;
