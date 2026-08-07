import { describe, it, expect } from 'vitest';
import type { ChatEntry } from '@riai/canvas-contracts';
import {
  selectRiaiRecentChats,
  selectServiceNowChats,
  selectCollabChats,
  selectSharedChats,
} from '../selectors';

// ── Fixtures ──────────────────────────────────────────────────────────────────

function makeChat(overrides: Partial<ChatEntry> = {}): ChatEntry {
  return {
    chat_id: 'c1',
    project_id: null,
    title: 'Test chat',
    created_from: null,
    type: null,
    journey_ids: [],
    created_at: '2026-01-01T00:00:00Z',
    last_activity_at: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

const REGULAR   = makeChat({ chat_id: 'regular',    created_from: null,                    type: null         });
const SERVICENOW = makeChat({ chat_id: 'servicenow', created_from: 'servicenow_remediate',  type: null         });
const COLLAB    = makeChat({ chat_id: 'collab',     created_from: null,                    type: 'collab-chat' });
const WORKLIST  = makeChat({ chat_id: 'worklist',   created_from: 'worklist',              type: null         });
// Edge case: ServiceNow + collab combined — goes to Collab only (type wins)
const SN_COLLAB = makeChat({ chat_id: 'sn-collab',  created_from: 'servicenow_remediate',  type: 'collab-chat' });
const SHARED = makeChat({ chat_id: 'shared', created_from: null, type: 'shared' });

const ALL = [REGULAR, SERVICENOW, COLLAB, WORKLIST, SN_COLLAB, SHARED];

// ── selectRiaiRecentChats ──────────────────────────────────────────────────────

describe('selectRiaiRecentChats', () => {
  it('includes regular chats (null created_from, null type)', () => {
    expect(selectRiaiRecentChats([REGULAR])).toHaveLength(1);
  });

  it('excludes worklist chats', () => {
    expect(selectRiaiRecentChats([WORKLIST])).toHaveLength(0);
  });

  it('excludes ServiceNow chats', () => {
    expect(selectRiaiRecentChats([SERVICENOW])).toHaveLength(0);
  });

  it('excludes Collab chats', () => {
    expect(selectRiaiRecentChats([COLLAB])).toHaveLength(0);
  });

  it('excludes ServiceNow+Collab combined chats', () => {
    expect(selectRiaiRecentChats([SN_COLLAB])).toHaveLength(0);
  });

  it('excludes shared chats', () => {
    expect(selectRiaiRecentChats([SHARED])).toHaveLength(0);
  });

  it('returns only regular chats from a mixed list', () => {
    const result = selectRiaiRecentChats(ALL);
    expect(result).toHaveLength(1);
    expect(result[0].chat_id).toBe('regular');
  });

  it('returns empty array for empty input', () => {
    expect(selectRiaiRecentChats([])).toHaveLength(0);
  });
});

describe('selectSharedChats', () => {
  it('returns only shared chats from a mixed list', () => {
    expect(selectSharedChats(ALL)).toEqual([SHARED]);
  });
});

// ── selectServiceNowChats ─────────────────────────────────────────────────────

describe('selectServiceNowChats', () => {
  it('includes ServiceNow chats (created_from=servicenow_remediate, type=null)', () => {
    expect(selectServiceNowChats([SERVICENOW])).toHaveLength(1);
  });

  it('excludes regular chats', () => {
    expect(selectServiceNowChats([REGULAR])).toHaveLength(0);
  });

  it('excludes worklist chats', () => {
    expect(selectServiceNowChats([WORKLIST])).toHaveLength(0);
  });

  it('excludes ServiceNow+Collab chats (collab type wins)', () => {
    expect(selectServiceNowChats([SN_COLLAB])).toHaveLength(0);
  });

  it('returns only ServiceNow chats from a mixed list', () => {
    const result = selectServiceNowChats(ALL);
    expect(result).toHaveLength(1);
    expect(result[0].chat_id).toBe('servicenow');
  });

  it('returns empty array for empty input', () => {
    expect(selectServiceNowChats([])).toHaveLength(0);
  });
});

// ── selectCollabChats ─────────────────────────────────────────────────────────

describe('selectCollabChats', () => {
  it('includes Collab chats (type=collab-chat)', () => {
    expect(selectCollabChats([COLLAB])).toHaveLength(1);
  });

  it('includes ServiceNow+Collab combined chats (type wins)', () => {
    expect(selectCollabChats([SN_COLLAB])).toHaveLength(1);
  });

  it('excludes regular chats', () => {
    expect(selectCollabChats([REGULAR])).toHaveLength(0);
  });

  it('excludes ServiceNow-only chats', () => {
    expect(selectCollabChats([SERVICENOW])).toHaveLength(0);
  });

  it('excludes worklist chats', () => {
    expect(selectCollabChats([WORKLIST])).toHaveLength(0);
  });

  it('returns both Collab chats from a mixed list', () => {
    const result = selectCollabChats(ALL);
    expect(result).toHaveLength(2);
    const ids = result.map((c) => c.chat_id);
    expect(ids).toContain('collab');
    expect(ids).toContain('sn-collab');
  });

  it('returns empty array for empty input', () => {
    expect(selectCollabChats([])).toHaveLength(0);
  });
});

// ── Partition invariant ───────────────────────────────────────────────────────
// Every chat must appear in exactly one section (or be hidden if worklist).

describe('partition invariant', () => {
  it('regular chat appears in exactly one section', () => {
    const recent    = selectRiaiRecentChats([REGULAR]).length;
    const servicenow = selectServiceNowChats([REGULAR]).length;
    const collab    = selectCollabChats([REGULAR]).length;
    const shared = selectSharedChats([REGULAR]).length;
    expect(recent + servicenow + collab + shared).toBe(1);
  });

  it('ServiceNow chat appears in exactly one section', () => {
    const total =
      selectRiaiRecentChats([SERVICENOW]).length +
      selectServiceNowChats([SERVICENOW]).length +
      selectCollabChats([SERVICENOW]).length +
      selectSharedChats([SERVICENOW]).length;
    expect(total).toBe(1);
  });

  it('Collab chat appears in exactly one section', () => {
    const total =
      selectRiaiRecentChats([COLLAB]).length +
      selectServiceNowChats([COLLAB]).length +
      selectCollabChats([COLLAB]).length +
      selectSharedChats([COLLAB]).length;
    expect(total).toBe(1);
  });

  it('worklist chat appears in no section (hidden)', () => {
    const total =
      selectRiaiRecentChats([WORKLIST]).length +
      selectServiceNowChats([WORKLIST]).length +
      selectCollabChats([WORKLIST]).length +
      selectSharedChats([WORKLIST]).length;
    expect(total).toBe(0);
  });

  it('ServiceNow+Collab chat appears in exactly one section (Collab)', () => {
    const total =
      selectRiaiRecentChats([SN_COLLAB]).length +
      selectServiceNowChats([SN_COLLAB]).length +
      selectCollabChats([SN_COLLAB]).length +
      selectSharedChats([SN_COLLAB]).length;
    expect(total).toBe(1);
    expect(selectCollabChats([SN_COLLAB])).toHaveLength(1);
  });

  it('shared chat appears in exactly one section (Shared)', () => {
    const total =
      selectRiaiRecentChats([SHARED]).length +
      selectServiceNowChats([SHARED]).length +
      selectCollabChats([SHARED]).length +
      selectSharedChats([SHARED]).length;
    expect(total).toBe(1);
  });
});
