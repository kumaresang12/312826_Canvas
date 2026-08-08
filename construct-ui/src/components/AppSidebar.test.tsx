import React from 'react';
import { render, screen } from '@testing-library/react';
import { AppSidebar } from './AppSidebar';

const mockNavigate = vi.fn();
const mockLogout = vi.fn();
const mockCreateChat = vi.fn();
const mockRefreshChats = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
    useLocation: () => ({ pathname: '/home/dashboard', state: null }),
  };
});

vi.mock('@riai/canvas-ui', () => ({
  Sidebar: ({ nav, children }: { nav: React.ReactNode; children: React.ReactNode }) => (
    <div>
      <nav>{nav}</nav>
      <div>{children}</div>
    </div>
  ),
}));

vi.mock('@riai/canvas-shell', () => ({
  SidebarNavItem: ({ label, to, icon }: { label: string; to: string; icon?: string }) => (
    <a href={to} data-icon={icon}>
      {label}
    </a>
  ),
  RecentChatsSection: () => null,
  ProjectsSection: () => null,
  ArchivedSection: () => null,
  FederatedRemoteNavItems: () => null,
  useSidebarData: () => ({
    allChats: [],
    refresh: { chats: mockRefreshChats },
  }),
  useSidebarActions: () => ({ createChat: mockCreateChat }),
  useSubSidebar: () => null,
  useAuth: () => ({
    user: { name: 'Test User', email: 'test@example.com' },
    logout: mockLogout,
  }),
}));

vi.mock('../sidebar/ServiceNowChatsSection', () => ({ ServiceNowChatsSection: () => null }));
vi.mock('../sidebar/CollabChatsSection', () => ({ CollabChatsSection: () => null }));
vi.mock('../sidebar/SharedChatsSection', () => ({ SharedChatsSection: () => null }));
vi.mock('../sidebar/selectors', () => ({ selectRiaiRecentChats: vi.fn() }));
vi.mock('../sidebar/openChatNavigation', () => ({
  DRAFT_CHAT_NAV_STATE: { draft: true },
  afterSidebarProjectRestored: vi.fn(),
  openArchivedProject: vi.fn(),
  openDraftChat: vi.fn(),
  openRegularChat: vi.fn(),
  openSidebarCreateProject: vi.fn(),
  prepareDraftChatNav: vi.fn(),
}));
vi.mock('../sidebar/ensureDefaultSidebarCollapsed', () => ({
  ensureDefaultSidebarCollapsed: vi.fn(),
  RIAI_SIDEBAR_COLLAPSED_KEY: 'riai-sidebar-collapsed',
}));
vi.mock('../sidebar/useRefreshSidebarOnExpand', () => ({
  useRefreshSidebarOnExpand: vi.fn(),
}));
vi.mock('@/utils/userRoles', () => ({ getRoleByEmail: vi.fn(() => 'Admin') }));
vi.mock('../api/workspacesService', () => ({ clearCachedWorkspaces: vi.fn() }));

describe('AppSidebar', () => {
  it('renders Service Intelligence as a top-level nav item with the New Chat icon', () => {
    render(<AppSidebar />);

    const link = screen.getByRole('link', { name: 'Service Intelligence' });
    expect(link).toHaveAttribute('href', '/home/service-intelligence');
    expect(link).toHaveAttribute('data-icon', 'sparkles');
  });
});