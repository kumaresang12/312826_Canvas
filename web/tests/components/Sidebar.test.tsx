import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import Sidebar from '../../src/components/Sidebar';

// Sidebar depends on hooks that throw without their providers, so the
// provider-backed modules are mocked here. The bare `render(<Sidebar />)` the
// old test used could never run once Sidebar started consuming useAuth /
// useProjects / the session-api hooks / react-router. Stores are left real —
// zustand hooks work without a provider and return safe defaults.
//
// NOTE: Sidebar fires fire-and-forget data-loading effects on mount (chat
// sessions, favorites, archived projects). React may log benign "update not
// wrapped in act(...)" warnings when those resolve; they do not fail the test.
// Wrapping render in an async act() instead deadlocks against the component's
// recurring effects, so the synchronous render below is intentional.
vi.mock('../../src/auth/hooks/useAuth', () => ({
  useAuth: () => ({
    user: { name: 'Sergio Gonzalez', email: 'sergio.gonzalez@example.com' },
  }),
}));

vi.mock('../../src/contexts/ProjectsContext', () => ({
  useProjects: () => ({
    projects: [],
    refreshProjects: vi.fn(),
    removeProject: vi.fn(),
    updateProjectName: vi.fn(),
    createdByMeProjectIds: [],
  }),
}));

vi.mock('../../src/api/session-api', () => ({
  addtoFavoriteChat: () => vi.fn(async () => undefined),
  useCreateChatSession: () => vi.fn(async () => ({ chat_id: 'new-chat' })),
  useDeleteChatSession: () => vi.fn(async () => undefined),
  useDeleteProject: () => vi.fn(async () => undefined),
  useGetArchiveProjects: () => vi.fn(async () => []),
  useGetFavorites: () => vi.fn(async () => []),
  useListChatSessions: () => vi.fn(async () => []),
  useRenameChatSession: () => vi.fn(async () => undefined),
  useRestoreProject: () => vi.fn(async () => undefined),
  useUpdateProject: () => vi.fn(async () => undefined),
}));

type SidebarProps = Partial<{
  onToggle: (collapsed: boolean) => void;
}>;

const renderSidebar = (props: SidebarProps = {}) =>
  render(
    <MemoryRouter>
      <Sidebar {...props} />
    </MemoryRouter>
  );

describe('Sidebar', () => {
  describe('Rendering', () => {
    it('renders the sidebar container', () => {
      renderSidebar();
      expect(screen.getByTestId('sidebar-container')).toBeInTheDocument();
    });

    it('starts collapsed by default', () => {
      renderSidebar();
      expect(screen.getByTestId('sidebar-container')).toHaveAttribute('data-collapsed', 'true');
    });

    it('renders the user-profile control with the authenticated user name', () => {
      renderSidebar();
      // Resilient to RIAI-5706 / PR #662 (which swaps the static avatar img for a
      // dynamic-initials element): assert the profile control and the mocked user
      // name, never the removed "Matthew Hogger" fallback or the avatar alt="User".
      expect(screen.getByLabelText('User profile')).toBeInTheDocument();
      expect(screen.getByText('Sergio Gonzalez')).toBeInTheDocument();
    });

    it('exposes both collapse and expand toggle controls', () => {
      renderSidebar();
      expect(screen.getByLabelText('Expand sidebar')).toBeInTheDocument();
      expect(screen.getByLabelText('Collapse sidebar')).toBeInTheDocument();
    });
  });

  describe('Collapse / expand behaviour', () => {
    it('expands when the expand control is clicked', () => {
      renderSidebar();
      const container = screen.getByTestId('sidebar-container');
      expect(container).toHaveAttribute('data-collapsed', 'true');

      fireEvent.click(screen.getByLabelText('Expand sidebar'));

      expect(container).toHaveAttribute('data-collapsed', 'false');
    });

    it('collapses again when the collapse control is clicked', () => {
      renderSidebar();
      const container = screen.getByTestId('sidebar-container');

      fireEvent.click(screen.getByLabelText('Expand sidebar'));
      expect(container).toHaveAttribute('data-collapsed', 'false');

      fireEvent.click(screen.getByLabelText('Collapse sidebar'));
      expect(container).toHaveAttribute('data-collapsed', 'true');
    });

    it('reveals Recent Chats once expanded', () => {
      renderSidebar();
      fireEvent.click(screen.getByLabelText('Expand sidebar'));

      expect(screen.getByText('Recent Chats')).toBeInTheDocument();
    });
  });

  describe('onToggle callback', () => {
    it('invokes onToggle with the new collapsed state on each toggle', () => {
      const onToggle = vi.fn();
      renderSidebar({ onToggle });

      fireEvent.click(screen.getByLabelText('Expand sidebar'));
      expect(onToggle).toHaveBeenLastCalledWith(false);

      fireEvent.click(screen.getByLabelText('Collapse sidebar'));
      expect(onToggle).toHaveBeenLastCalledWith(true);
    });

    it('does not throw when onToggle is not provided', () => {
      renderSidebar();
      expect(() => fireEvent.click(screen.getByLabelText('Expand sidebar'))).not.toThrow();
    });
  });

  describe('Accessibility', () => {
    it('gives the toggle controls aria-labels', () => {
      renderSidebar();
      expect(screen.getByLabelText('Expand sidebar')).toHaveAttribute('aria-label', 'Expand sidebar');
      expect(screen.getByLabelText('Collapse sidebar')).toHaveAttribute(
        'aria-label',
        'Collapse sidebar'
      );
    });
  });
});
