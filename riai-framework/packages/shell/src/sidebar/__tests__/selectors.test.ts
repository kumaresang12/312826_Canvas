import { describe, it, expect } from 'vitest';
import type { FavoriteEntry, ProjectEntry } from '@riai/canvas-contracts';
import {
  isProjectEditable,
  isProjectOwner,
  selectFavoritedChatIds,
  selectFavoritedProjectIds,
} from '../selectors';

// ── Fixtures ──────────────────────────────────────────────────────────────────

function makeProject(overrides: Partial<ProjectEntry> = {}): ProjectEntry {
  return {
    project_id: 'proj-1',
    project_name: 'Test project',
    deleted_at: null,
    updated_at: null,
    team_members: [],
    ...overrides,
  };
}

function makeFavorite(overrides: Partial<FavoriteEntry> = {}): FavoriteEntry {
  return {
    entity_type: 'chat_session',
    project_id: null,
    chat_session_id: 'chat-1',
    is_favorite: true,
    ...overrides,
  };
}

// ── selectFavoritedProjectIds ──────────────────────────────────────────────────

describe('selectFavoritedProjectIds', () => {
  it('returns a Set of favorited project IDs', () => {
    const fav = makeFavorite({ entity_type: 'project', project_id: 'proj-a', chat_session_id: null });
    const set = selectFavoritedProjectIds([fav]);
    expect(set.has('proj-a')).toBe(true);
  });

  it('excludes non-favorite entries', () => {
    const fav = makeFavorite({
      entity_type: 'project',
      project_id: 'proj-a',
      chat_session_id: null,
      is_favorite: false,
    });
    expect(selectFavoritedProjectIds([fav]).size).toBe(0);
  });

  it('excludes chat_session entities', () => {
    const fav = makeFavorite({ entity_type: 'chat_session', project_id: null });
    expect(selectFavoritedProjectIds([fav]).size).toBe(0);
  });

  it('returns empty set for empty input', () => {
    expect(selectFavoritedProjectIds([]).size).toBe(0);
  });
});

// ── selectFavoritedChatIds ─────────────────────────────────────────────────────

describe('selectFavoritedChatIds', () => {
  it('returns a Set of favorited chat session IDs', () => {
    const fav = makeFavorite({ chat_session_id: 'chat-x' });
    expect(selectFavoritedChatIds([fav]).has('chat-x')).toBe(true);
  });

  it('excludes project entities', () => {
    const fav = makeFavorite({ entity_type: 'project', project_id: 'proj-a', chat_session_id: null });
    expect(selectFavoritedChatIds([fav]).size).toBe(0);
  });

  it('excludes non-favorite entries', () => {
    const fav = makeFavorite({ is_favorite: false });
    expect(selectFavoritedChatIds([fav]).size).toBe(0);
  });
});

// ── isProjectOwner ─────────────────────────────────────────────────────────────

describe('isProjectOwner', () => {
  it('returns true when user is owner', () => {
    const project = makeProject({
      team_members: [{ id: 'user-1', first_name: 'A', last_name: 'B', role: 'owner' }],
    });
    expect(isProjectOwner(project, 'user-1')).toBe(true);
  });

  it('returns true when owner role is upper-cased (case-insensitive)', () => {
    const project = makeProject({
      team_members: [{ id: 'user-1', first_name: 'A', last_name: 'B', role: 'Owner' }],
    });
    expect(isProjectOwner(project, 'user-1')).toBe(true);
  });

  it('returns false when user is editor, not owner', () => {
    const project = makeProject({
      team_members: [{ id: 'user-1', first_name: 'A', last_name: 'B', role: 'editor' }],
    });
    expect(isProjectOwner(project, 'user-1')).toBe(false);
  });

  it('returns false when user is not in team_members', () => {
    const project = makeProject({
      team_members: [{ id: 'other', first_name: 'A', last_name: 'B', role: 'owner' }],
    });
    expect(isProjectOwner(project, 'user-1')).toBe(false);
  });

  it('returns false when team_members is undefined', () => {
    const project = makeProject({ team_members: undefined });
    expect(isProjectOwner(project, 'user-1')).toBe(false);
  });
});

// ── isProjectEditable ──────────────────────────────────────────────────────────

describe('isProjectEditable', () => {
  it('returns true for owner', () => {
    const project = makeProject({
      team_members: [{ id: 'u1', first_name: 'A', last_name: 'B', role: 'owner' }],
    });
    expect(isProjectEditable(project, 'u1')).toBe(true);
  });

  it('returns true for editor', () => {
    const project = makeProject({
      team_members: [{ id: 'u1', first_name: 'A', last_name: 'B', role: 'editor' }],
    });
    expect(isProjectEditable(project, 'u1')).toBe(true);
  });

  it('returns false for member', () => {
    const project = makeProject({
      team_members: [{ id: 'u1', first_name: 'A', last_name: 'B', role: 'member' }],
    });
    expect(isProjectEditable(project, 'u1')).toBe(false);
  });

  it('returns false when user not in team', () => {
    const project = makeProject({
      team_members: [{ id: 'other', first_name: 'A', last_name: 'B', role: 'owner' }],
    });
    expect(isProjectEditable(project, 'u1')).toBe(false);
  });
});
