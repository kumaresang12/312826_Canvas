import type { AccountMenuItem } from '@riai/canvas-ui';
import {
  Globe01,
  HelpOctagon,
  InfoCircle,
  LogOut04,
  MessageHeartCircle,
  Settings02,
  Translate01,
  User02,
} from '@untitledui/icons';
import type { TenantMenuItem } from '../api/workspacesService';
import type { WorkspaceMenuStatus } from './useTenantWorkspaces';
import {
  ACCOUNT_LANGUAGES,
  ACCOUNT_PERSONAS,
  type AccountLanguageId,
  type AccountPersonaId,
} from './accountMenuOptions';

/**
 * Account menu item shape expected after the Framework submenu API bump
 * (`@riai/canvas-ui` AccountMenuItem with optional `submenu` / `dividerBefore`).
 * Cast at the Sidebar boundary until construct-ui depends on that release.
 */
export type RiaiAccountMenuItem = AccountMenuItem & {
  id?: string;
  dividerBefore?: boolean;
  submenu?: {
    items?: { id: string; label: string }[];
    sections?: { id: string; title?: string; items: { id: string; label: string }[] }[];
    selectedId?: string | null;
    onSelect: (id: string) => void;
    'aria-label'?: string;
  };
};

export interface BuildAccountMenuItemsArgs {
  personaId: AccountPersonaId;
  onPersonaSelect: (id: AccountPersonaId) => void;
  languageId: AccountLanguageId;
  onLanguageSelect: (id: AccountLanguageId) => void;
  tenants: TenantMenuItem[];
  workspaces: TenantMenuItem[];
  workspaceStatus: WorkspaceMenuStatus;
  workspaceErrorMessage: string | null;
  workspaceSelectedId: string | null;
  onWorkspaceSelect: (id: string) => void;
  onSettings: () => void;
  onHelpSupport: () => void;
  onFeedback: () => void;
  onAboutReinvention: () => void;
  onLogout: () => void;
}

function workspaceSubmenuOptions(args: BuildAccountMenuItemsArgs): NonNullable<
  RiaiAccountMenuItem['submenu']
> {
  const { workspaceStatus, workspaceErrorMessage, tenants, workspaces } = args;

  if (workspaceStatus === 'loading') {
    return {
      'aria-label': 'Workspace',
      items: [{ id: '__status', label: 'Loading workspaces…' }],
      onSelect: () => {},
    };
  }
  if (workspaceStatus === 'error') {
    return {
      'aria-label': 'Workspace',
      items: [{ id: '__status', label: workspaceErrorMessage ?? 'Failed to load workspaces' }],
      onSelect: () => {},
    };
  }
  if (workspaceStatus === 'empty' || (tenants.length === 0 && workspaces.length === 0)) {
    return {
      'aria-label': 'Workspace',
      items: [{ id: '__status', label: 'No workspaces available' }],
      onSelect: () => {},
    };
  }

  const sections: NonNullable<RiaiAccountMenuItem['submenu']>['sections'] = [];
  if (tenants.length > 0) {
    sections.push({
      id: 'tenant',
      title: 'Tenant',
      items: tenants.map((t) => ({ id: t.id, label: t.label })),
    });
  }
  if (workspaces.length > 0) {
    sections.push({
      id: 'workspace',
      title: 'Workspace',
      items: workspaces.map((w) => ({ id: w.id, label: w.label })),
    });
  }

  return {
    'aria-label': 'Workspace',
    selectedId: args.workspaceSelectedId,
    sections,
    onSelect: (id) => {
      if (id.startsWith('__')) return;
      args.onWorkspaceSelect(id);
    },
  };
}

/**
 * Product account-menu rows for Framework `<Sidebar menuItems={…}>`.
 * Framework owns flyout chrome; construct-ui owns option data + actions.
 */
export function buildAccountMenuItems(args: BuildAccountMenuItemsArgs): RiaiAccountMenuItem[] {
  return [
    {
      id: 'persona',
      icon: User02,
      label: 'Persona',
      submenu: {
        'aria-label': 'Persona',
        selectedId: args.personaId,
        items: ACCOUNT_PERSONAS.map((p) => ({ id: p.id, label: p.label })),
        onSelect: (id) => {
          if (ACCOUNT_PERSONAS.some((p) => p.id === id)) {
            args.onPersonaSelect(id as AccountPersonaId);
          }
        },
      },
    },
    {
      id: 'workspace',
      icon: Globe01,
      label: 'Workspace',
      submenu: workspaceSubmenuOptions(args),
    },
    {
      id: 'language',
      icon: Translate01,
      label: 'Language',
      submenu: {
        'aria-label': 'Language',
        selectedId: args.languageId,
        items: ACCOUNT_LANGUAGES.map((l) => ({ id: l.id, label: l.label })),
        onSelect: (id) => {
          if (ACCOUNT_LANGUAGES.some((l) => l.id === id)) {
            args.onLanguageSelect(id as AccountLanguageId);
          }
        },
      },
    },
    {
      id: 'settings',
      icon: Settings02,
      label: 'Settings',
      dividerBefore: true,
      onClick: args.onSettings,
    },
    {
      id: 'help',
      icon: HelpOctagon,
      label: 'Help & Support',
      onClick: args.onHelpSupport,
    },
    {
      id: 'feedback',
      icon: MessageHeartCircle,
      label: 'Feedback',
      onClick: args.onFeedback,
    },
    {
      id: 'about',
      icon: InfoCircle,
      label: 'About Reinvention',
      onClick: args.onAboutReinvention,
    },
    {
      id: 'logout',
      icon: LogOut04,
      label: 'Logout',
      onClick: args.onLogout,
    },
  ];
}
