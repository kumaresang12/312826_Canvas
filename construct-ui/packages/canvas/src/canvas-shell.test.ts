import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const css = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), 'canvas-shell.css'),
  'utf8',
);

describe('canvas-shell.css', () => {
  it('Fix 9 is CSS-only with a fixed right span toward chat', () => {
    expect(css).toContain(
      'Fix 9 (TEMP): chat shares tab-bar row; CSS-only strip border',
    );
    expect(css).toContain('right: 25%');
    expect(css).toContain('background: transparent');
    expect(css).toContain(
      'border-bottom: 1px solid var(--color-border-default, #e9eaeb)',
    );
    expect(css).toContain('pointer-events: none');
    expect(css).toContain('.app-chat__header');
    expect(css).toContain('border-left: 1px solid var(--color-border-default');
    expect(css).not.toContain('--riai-chat-col-width');
  });
});
