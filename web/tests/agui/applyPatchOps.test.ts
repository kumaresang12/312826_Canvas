/**
 * Unit tests for the JSON-Patch reducer used by the AG-UI brief stream.
 *
 * The reducer hand-rolls a tiny subset of RFC 6902 (replace/add/remove)
 * because pulling fast-json-patch into the bundle is heavier than the
 * patch shapes UMP actually emits warrant. These tests pin the contract:
 *
 * 1. Depth-1 + depth-2 paths work (what UMP emits today).
 * 2. Depth-3+ paths are rejected loudly and the op is dropped — without
 *    this guard a future server-side path like
 *    `/sectionStatus/audience/status` would silently overwrite the
 *    parent with `{ status: {} }` instead of setting the leaf.
 * 3. The input target is not mutated (callers rely on referential
 *    equality of the previous brief snapshot for React rendering).
 */

import { describe, expect, it, vi } from 'vitest';

import { applyPatchOps } from '../../src/features/agui/applyPatchOps';

describe('applyPatchOps', () => {
  it('applies a depth-1 replace', () => {
    const out = applyPatchOps({ a: 1, b: 2 }, [{ op: 'replace', path: '/a', value: 9 }]);
    expect(out).toEqual({ a: 9, b: 2 });
  });

  it('applies a depth-2 replace (sectionStatus pattern)', () => {
    const target = { sectionStatus: { competitor: { status: 'idle' } } };
    const out = applyPatchOps(target, [
      {
        op: 'replace',
        path: '/sectionStatus/audience',
        value: { status: 'streamed', agentId: 'audience_matcher' },
      },
    ]);
    expect(out.sectionStatus).toEqual({
      competitor: { status: 'idle' },
      audience: { status: 'streamed', agentId: 'audience_matcher' },
    });
  });

  it('drops depth-3 ops and logs an error (regression guard)', () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const target = { sectionStatus: { audience: { status: 'idle' } } };
    const out = applyPatchOps(target, [
      // Depth-3 path that the current UMP API does NOT emit. If a future
      // server change introduces this, the reducer would otherwise create
      // `{ status: { status: 'streamed' } }` — silently corrupting the
      // shape. Asserting + dropping the op is the safer failure mode.
      { op: 'replace', path: '/sectionStatus/audience/status', value: 'streamed' },
      // A valid depth-2 op in the same batch must still land.
      { op: 'replace', path: '/sectionStatus/competitor', value: { status: 'streamed' } },
    ]);
    expect(errSpy).toHaveBeenCalledTimes(1);
    expect(errSpy.mock.calls[0]?.[0]).toContain('depth 3');
    // Depth-3 dropped: audience untouched, NOT corrupted into nested form.
    expect(out.sectionStatus).toEqual({
      audience: { status: 'idle' },
      competitor: { status: 'streamed' },
    });
    errSpy.mockRestore();
  });

  it('handles add and remove', () => {
    const out = applyPatchOps({ a: { b: 1 } }, [
      { op: 'add', path: '/a/c', value: 2 },
      { op: 'remove', path: '/a/b' },
    ]);
    expect(out).toEqual({ a: { c: 2 } });
  });

  it('does not mutate the input target', () => {
    const target = { sectionStatus: { audience: { status: 'idle' } } };
    const original = JSON.stringify(target);
    applyPatchOps(target, [
      { op: 'replace', path: '/sectionStatus/audience', value: { status: 'streamed' } },
    ]);
    expect(JSON.stringify(target)).toBe(original);
  });
});
