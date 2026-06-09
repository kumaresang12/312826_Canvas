/**
 * AI Instruction Freshness & Structure Tests
 *
 * Guardrails for the AI-instruction system (see docs/ai-instructions.md). These keep
 * the instructions present and structurally sound, and surface staleness as a visible
 * signal rather than a guess:
 *   - the canonical files exist and are non-trivial
 *   - Copilot's entry points at AGENTS.md (single source of truth)
 *   - each path-scoped *.instructions.md has the required frontmatter
 *     (applyTo / owner / lastReviewed)
 *   - lastReviewed is a valid date — and we WARN (not fail) when it's > 90 days old,
 *     so a stale review shows up in CI output without blocking unrelated work.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync, readdirSync } from 'fs';
import { resolve, join } from 'path';

const ROOT = resolve(__dirname, '../..');
const STALE_AFTER_DAYS = 90;

function read(rel: string): string {
  return readFileSync(join(ROOT, rel), 'utf8');
}

describe('AI instructions — presence & structure', () => {
  it('AGENTS.md (source of truth) exists and is substantial', () => {
    expect(existsSync(join(ROOT, 'AGENTS.md'))).toBe(true);
    expect(read('AGENTS.md').length).toBeGreaterThan(500);
  });

  it('Copilot repo instructions exist and point at AGENTS.md (no duplicated source)', () => {
    const p = '.github/copilot-instructions.md';
    expect(existsSync(join(ROOT, p)), `${p} exists`).toBe(true);
    expect(read(p)).toContain('AGENTS.md');
  });

  it('a ui.instructions.md exists for path-scoped UI rules', () => {
    expect(existsSync(join(ROOT, '.github/instructions/ui.instructions.md'))).toBe(true);
  });
});

describe('AI instructions — frontmatter & freshness', () => {
  const dir = join(ROOT, '.github/instructions');
  const files = existsSync(dir)
    ? readdirSync(dir).filter((f) => f.endsWith('.instructions.md'))
    : [];

  it('has at least one path-scoped instruction file', () => {
    expect(files.length).toBeGreaterThan(0);
  });

  for (const file of files) {
    describe(file, () => {
      const content = readFileSync(join(dir, file), 'utf8');
      const fm = content.match(/^---\n([\s\S]*?)\n---/);

      it('has frontmatter with applyTo, owner, and lastReviewed', () => {
        expect(fm, 'frontmatter block').not.toBeNull();
        const block = fm?.[1] ?? '';
        expect(block, 'applyTo').toMatch(/applyTo:/);
        expect(block, 'owner').toMatch(/owner:/);
        expect(block, 'lastReviewed').toMatch(/lastReviewed:/);
      });

      it('lastReviewed is a valid date (warns when stale)', () => {
        const m = content.match(/lastReviewed:\s*["']?(\d{4}-\d{2}-\d{2})["']?/);
        expect(m, 'lastReviewed date present').not.toBeNull();
        const reviewed = new Date(m![1]);
        expect(Number.isNaN(reviewed.getTime())).toBe(false);

        const ageDays = (Date.now() - reviewed.getTime()) / 86_400_000;
        if (ageDays > STALE_AFTER_DAYS) {
          // Intentionally a warning, not a failure — visible in CI without blocking.
          console.warn(
            `[ai-instructions] ${file} was last reviewed ${Math.round(ageDays)} days ago ` +
              `(> ${STALE_AFTER_DAYS}). Re-review against the code and bump lastReviewed. ` +
              `See docs/ai-instructions.md.`,
          );
        }
      });
    });
  }
});
