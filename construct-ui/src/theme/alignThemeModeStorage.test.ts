/**
 * @vitest-environment jsdom
 */
import { beforeEach, describe, expect, it } from 'vitest';
import {
  alignThemeModeStorage,
  LEGACY_MODE_KEY,
  SHELL_MODE_KEY,
} from './alignThemeModeStorage';

function memoryStorage(initial: Record<string, string> = {}): Storage {
  const map = new Map(Object.entries(initial));
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key: string) => (map.has(key) ? map.get(key)! : null),
    key: (index: number) => [...map.keys()][index] ?? null,
    removeItem: (key: string) => {
      map.delete(key);
    },
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

describe('alignThemeModeStorage', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('defaults to light and writes both keys when neither is set', () => {
    const storage = memoryStorage();
    expect(alignThemeModeStorage(storage)).toBe('light');
    expect(storage.getItem(SHELL_MODE_KEY)).toBe('light');
    expect(storage.getItem(LEGACY_MODE_KEY)).toBe('light');
  });

  it('prefers the shell key when both are set and differ', () => {
    const storage = memoryStorage({
      [SHELL_MODE_KEY]: 'dark',
      [LEGACY_MODE_KEY]: 'light',
    });
    expect(alignThemeModeStorage(storage)).toBe('dark');
    expect(storage.getItem(LEGACY_MODE_KEY)).toBe('dark');
  });

  it('falls back to the legacy key when shell is missing', () => {
    const storage = memoryStorage({ [LEGACY_MODE_KEY]: 'dark' });
    expect(alignThemeModeStorage(storage)).toBe('dark');
    expect(storage.getItem(SHELL_MODE_KEY)).toBe('dark');
  });

  it('ignores invalid values', () => {
    const storage = memoryStorage({
      [SHELL_MODE_KEY]: 'purple',
      [LEGACY_MODE_KEY]: 'nope',
    });
    expect(alignThemeModeStorage(storage)).toBe('light');
  });
});
