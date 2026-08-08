import { describe, expect, it, vi } from 'vitest';
import { buildAccountMenuItems } from './buildAccountMenuItems';
import { DEFAULT_ACCOUNT_LANGUAGE, DEFAULT_ACCOUNT_PERSONA } from './accountMenuOptions';

const actions = {
  onPersonaSelect: vi.fn(),
  onLanguageSelect: vi.fn(),
  onWorkspaceSelect: vi.fn(),
  onSettings: vi.fn(),
  onHelpSupport: vi.fn(),
  onFeedback: vi.fn(),
  onAboutReinvention: vi.fn(),
  onLogout: vi.fn(),
};

describe('buildAccountMenuItems', () => {
  it('includes Persona, Workspace, Language submenus and action rows', () => {
    const items = buildAccountMenuItems({
      personaId: DEFAULT_ACCOUNT_PERSONA,
      languageId: DEFAULT_ACCOUNT_LANGUAGE,
      tenants: [{ id: 't1', label: 'Acme', section: 'tenant' }],
      workspaces: [{ id: 'w1', label: 'Default', section: 'workspace' }],
      workspaceStatus: 'ready',
      workspaceErrorMessage: null,
      workspaceSelectedId: 'w1',
      ...actions,
    });

    expect(items.map((i) => i.id)).toEqual([
      'persona',
      'workspace',
      'language',
      'settings',
      'help',
      'feedback',
      'about',
      'logout',
    ]);
    expect(items[0].submenu?.items?.map((o) => o.id)).toContain('service-engineer');
    expect(items[1].submenu?.sections?.map((s) => s.id)).toEqual(['tenant', 'workspace']);
    expect(items[2].submenu?.items?.length).toBeGreaterThan(1);
    expect(items.find((i) => i.id === 'settings')?.dividerBefore).toBe(true);
  });

  it('forwards submenu onSelect to product handlers', () => {
    const onPersonaSelect = vi.fn();
    const onWorkspaceSelect = vi.fn();
    const items = buildAccountMenuItems({
      personaId: DEFAULT_ACCOUNT_PERSONA,
      languageId: DEFAULT_ACCOUNT_LANGUAGE,
      tenants: [{ id: 't1', label: 'Acme', section: 'tenant' }],
      workspaces: [{ id: 'w1', label: 'Default', section: 'workspace' }],
      workspaceStatus: 'ready',
      workspaceErrorMessage: null,
      workspaceSelectedId: 'w1',
      ...actions,
      onPersonaSelect,
      onWorkspaceSelect,
    });

    items[0].submenu?.onSelect('manager');
    expect(onPersonaSelect).toHaveBeenCalledWith('manager');

    items[1].submenu?.onSelect('w1');
    expect(onWorkspaceSelect).toHaveBeenCalledWith('w1');
  });

  it('shows a status row when workspaces are loading', () => {
    const items = buildAccountMenuItems({
      personaId: DEFAULT_ACCOUNT_PERSONA,
      languageId: DEFAULT_ACCOUNT_LANGUAGE,
      tenants: [],
      workspaces: [],
      workspaceStatus: 'loading',
      workspaceErrorMessage: null,
      workspaceSelectedId: null,
      ...actions,
    });

    expect(items[1].submenu?.items?.[0]?.label).toMatch(/loading/i);
  });

  it('ignores workspace status placeholder selection', () => {
    const onWorkspaceSelect = vi.fn();
    const items = buildAccountMenuItems({
      personaId: DEFAULT_ACCOUNT_PERSONA,
      languageId: DEFAULT_ACCOUNT_LANGUAGE,
      tenants: [],
      workspaces: [],
      workspaceStatus: 'error',
      workspaceErrorMessage: 'Failed',
      workspaceSelectedId: null,
      ...actions,
      onWorkspaceSelect,
    });

    items[1].submenu?.onSelect('__status');
    expect(onWorkspaceSelect).not.toHaveBeenCalled();
  });
});
