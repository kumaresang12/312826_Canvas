import { render, act } from '@testing-library/react';
import { describe, it, expect, afterEach, beforeAll } from 'vitest';
import { ThemeProvider, useTheme, generateTheme } from './index';

// jsdom in this setup doesn't ship a working localStorage; provide a minimal one.
beforeAll(() => {
  const store = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      setItem: (k: string, v: string) => void store.set(k, String(v)),
      removeItem: (k: string) => void store.delete(k),
      clear: () => store.clear(),
      key: (i: number) => [...store.keys()][i] ?? null,
      get length() {
        return store.size;
      },
    },
  });
});

const takeda = generateTheme('takeda', {
  color: { brand: { '600': { $value: '#abcdef' } } },
}, { name: 'Takeda' });

function ShowTheme() {
  const { theme } = useTheme();
  return <span data-testid="name">{theme.name}</span>;
}

afterEach(() => {
  document.head.querySelectorAll('style[data-riai-theme]').forEach((el) => el.remove());
  const root = document.documentElement;
  root.removeAttribute('data-theme');
  root.removeAttribute('data-mode');
  root.classList.remove('dark-mode', 'dark', 'light');
  localStorage.clear();
});

describe('ThemeProvider customThemes', () => {
  it('injects a <style> tag with the client theme CSS', () => {
    render(
      <ThemeProvider initialTheme="takeda" customThemes={[takeda]}>
        <div />
      </ThemeProvider>,
    );
    const style = document.head.querySelector('style[data-riai-theme="takeda"]');
    expect(style).not.toBeNull();
    expect(style!.textContent).toContain('[data-theme="takeda"]');
    expect(style!.textContent).toContain('--color-brand-600: #abcdef;');
  });

  it('activates the client theme via data-theme + exposes its metadata', () => {
    const { getByTestId } = render(
      <ThemeProvider initialTheme="takeda" customThemes={[takeda]}>
        <ShowTheme />
      </ThemeProvider>,
    );
    expect(document.documentElement.getAttribute('data-theme')).toBe('takeda');
    expect(getByTestId('name').textContent).toBe('Takeda');
  });

  it('removes injected styles on unmount', () => {
    const { unmount } = render(
      <ThemeProvider customThemes={[takeda]}>
        <div />
      </ThemeProvider>,
    );
    expect(document.head.querySelector('style[data-riai-theme="takeda"]')).not.toBeNull();
    act(() => unmount());
    expect(document.head.querySelector('style[data-riai-theme="takeda"]')).toBeNull();
  });

  it('works without customThemes (built-in themes unaffected)', () => {
    const { getByTestId } = render(
      <ThemeProvider initialTheme="reinvention">
        <ShowTheme />
      </ThemeProvider>,
    );
    expect(getByTestId('name').textContent).toBe('Reinvention AI');
  });
});
