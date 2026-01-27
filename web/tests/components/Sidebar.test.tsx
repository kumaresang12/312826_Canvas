import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import Sidebar from '../../src/components/Sidebar';

describe('Sidebar Component', () => {
  describe('Initial Rendering', () => {
    beforeEach(() => {
      render(<Sidebar />);
    });

    it('should render the sidebar container', () => {
      const sidebar = screen.getByTestId('sidebar-container');
      expect(sidebar).toBeInTheDocument();
    });

    it('should render the logo image', () => {
      const logo = screen.getByAltText('Reinvention AI');
      expect(logo).toBeInTheDocument();
    });

    it('should render all 8 menu items', () => {
      expect(screen.getByText('AI Starters')).toBeInTheDocument();
      expect(screen.getByText('Dashboard')).toBeInTheDocument();
      expect(screen.getByText('Actions')).toBeInTheDocument();
      expect(screen.getByText('Reinvent')).toBeInTheDocument();
      expect(screen.getByText('Discover')).toBeInTheDocument();
      expect(screen.getByText('AI Build')).toBeInTheDocument();
      expect(screen.getByText('Agent Store')).toBeInTheDocument();
      expect(screen.getByText('Start Chat')).toBeInTheDocument();
    });

    it('should render user profile section', () => {
      expect(screen.getByText('Matthew Hogger')).toBeInTheDocument();
      expect(screen.getByText('Solution Architect')).toBeInTheDocument();
    });

    it('should render user avatar', () => {
      const avatar = screen.getByAltText('User');
      expect(avatar).toBeInTheDocument();
    });

    it('should render Recent Chats section when expanded', () => {
      expect(screen.getByText('Recent Chats')).toBeInTheDocument();
    });

    it('should render collapse/expand button', () => {
      const toggleButton = screen.getByLabelText('Collapse sidebar');
      expect(toggleButton).toBeInTheDocument();
    });

    it('should start in expanded state', () => {
      const sidebar = screen.getByTestId('sidebar-container');
      expect(sidebar).toHaveClass('w-[16.25rem]');
    });
  });

  describe('Collapse/Expand Functionality', () => {
    beforeEach(() => {
      render(<Sidebar />);
    });

    it('should toggle sidebar to collapsed state when button is clicked', () => {
      const toggleButton = screen.getByLabelText('Collapse sidebar');
      const sidebar = screen.getByTestId('sidebar-container');

      fireEvent.click(toggleButton);

      expect(sidebar).toHaveClass('w-[5.625rem]');
      expect(screen.getByLabelText('Expand sidebar')).toBeInTheDocument();
    });

    it('should toggle sidebar back to expanded state', () => {
      const toggleButton = screen.getByLabelText('Collapse sidebar');

      fireEvent.click(toggleButton);
      const expandButton = screen.getByLabelText('Expand sidebar');
      fireEvent.click(expandButton);

      expect(screen.getByLabelText('Collapse sidebar')).toBeInTheDocument();
    });

    it('should hide Recent Chats section when collapsed', () => {
      const toggleButton = screen.getByLabelText('Collapse sidebar');

      expect(screen.getByText('Recent Chats')).toBeInTheDocument();

      fireEvent.click(toggleButton);

      expect(screen.queryByText('Recent Chats')).not.toBeInTheDocument();
    });

    it('should show Recent Chats section when expanded', () => {
      const toggleButton = screen.getByLabelText('Collapse sidebar');

      fireEvent.click(toggleButton);
      expect(screen.queryByText('Recent Chats')).not.toBeInTheDocument();

      fireEvent.click(screen.getByLabelText('Expand sidebar'));
      expect(screen.getByText('Recent Chats')).toBeInTheDocument();
    });

    it('should display chevron right icon when collapsed', () => {
      const toggleButton = screen.getByLabelText('Collapse sidebar');

      fireEvent.click(toggleButton);

      const expandButton = screen.getByLabelText('Expand sidebar');
      expect(expandButton.querySelector('svg')).toBeInTheDocument();
    });

    it('should display chevron left icon when expanded', () => {
      const toggleButton = screen.getByLabelText('Collapse sidebar');
      expect(toggleButton.querySelector('svg')).toBeInTheDocument();
    });

    it('should hide menu item labels when collapsed', () => {
      const toggleButton = screen.getByLabelText('Collapse sidebar');
      const dashboardLabel = screen.getByText('Dashboard');

      expect(dashboardLabel).toBeVisible();

      fireEvent.click(toggleButton);

      expect(dashboardLabel).toHaveClass('hidden');
    });

    it('should hide user profile text when collapsed', () => {
      const toggleButton = screen.getByLabelText('Collapse sidebar');
      const userName = screen.getByText('Matthew Hogger');

      expect(userName).toBeVisible();

      fireEvent.click(toggleButton);

      expect(userName.parentElement).toHaveClass('hidden');
    });
  });

  describe('Menu Item Interaction', () => {
    beforeEach(() => {
      render(<Sidebar />);
    });

    it('should change active item when clicking Dashboard', () => {
      const dashboard = screen.getByText('Dashboard');

      fireEvent.click(dashboard);

      expect(dashboard).toHaveClass('font-semibold');
    });

    it('should remove active state from previous item', () => {
      const aiStarters = screen.getByText('AI Starters');
      const dashboard = screen.getByText('Dashboard');

      expect(aiStarters).toHaveClass('font-semibold');

      fireEvent.click(dashboard);

      expect(aiStarters).not.toHaveClass('font-semibold');
      expect(dashboard).toHaveClass('font-semibold');
    });

    it('should make all menu items clickable', () => {
      const menuItems = [
        'AI Starters',
        'Dashboard',
        'Actions',
        'Reinvent',
        'Discover',
        'AI Build',
        'Agent Store',
        'Start Chat',
      ];

      menuItems.forEach((itemName) => {
        const item = screen.getByText(itemName);
        fireEvent.click(item);
        expect(item).toHaveClass('font-semibold');
      });
    });

    it('should apply gradient background to active item icon', () => {
      const dashboard = screen.getByText('Dashboard');
      fireEvent.click(dashboard);

      const iconContainer = dashboard.previousElementSibling;
      expect(iconContainer).toHaveClass('bg-gradient-to-b');
    });

    it('should maintain active state after multiple clicks', () => {
      const actions = screen.getByText('Actions');

      fireEvent.click(actions);
      fireEvent.click(actions);

      expect(actions).toHaveClass('font-semibold');
    });
  });

  describe('onToggle Callback', () => {
    it('should call onToggle with true when collapsing', () => {
      const onToggleMock = vi.fn();
      render(<Sidebar onToggle={onToggleMock} />);

      const toggleButton = screen.getByLabelText('Collapse sidebar');
      fireEvent.click(toggleButton);

      expect(onToggleMock).toHaveBeenCalledWith(true);
      expect(onToggleMock).toHaveBeenCalledTimes(1);
    });

    it('should call onToggle with false when expanding', () => {
      const onToggleMock = vi.fn();
      render(<Sidebar onToggle={onToggleMock} />);

      const toggleButton = screen.getByLabelText('Collapse sidebar');
      fireEvent.click(toggleButton);

      const expandButton = screen.getByLabelText('Expand sidebar');
      fireEvent.click(expandButton);

      expect(onToggleMock).toHaveBeenCalledWith(false);
      expect(onToggleMock).toHaveBeenCalledTimes(2);
    });

    it('should not throw error when onToggle is not provided', () => {
      render(<Sidebar />);

      const toggleButton = screen.getByLabelText('Collapse sidebar');

      expect(() => {
        fireEvent.click(toggleButton);
      }).not.toThrow();
    });
  });

  describe('Accessibility', () => {
    beforeEach(() => {
      render(<Sidebar />);
    });

    it('should have proper alt text for logo image', () => {
      expect(screen.getByAltText('Reinvention AI')).toBeInTheDocument();
    });

    it('should have proper alt text for user avatar', () => {
      expect(screen.getByAltText('User')).toBeInTheDocument();
    });

    it('should have aria-label on toggle button', () => {
      const toggleButton = screen.getByLabelText('Collapse sidebar');
      expect(toggleButton).toHaveAttribute('aria-label');
    });

    it('should update aria-label when state changes', () => {
      const toggleButton = screen.getByLabelText('Collapse sidebar');

      fireEvent.click(toggleButton);
      expect(screen.getByLabelText('Expand sidebar')).toBeInTheDocument();

      fireEvent.click(screen.getByLabelText('Expand sidebar'));
      expect(screen.getByLabelText('Collapse sidebar')).toBeInTheDocument();
    });

    it('should have cursor-pointer class on clickable elements', () => {
      const toggleButton = screen.getByLabelText('Collapse sidebar');
      expect(toggleButton).toHaveClass('cursor-pointer');
    });
  });

  describe('Edge Cases', () => {
    it('should handle rapid toggle clicks', () => {
      render(<Sidebar />);
      const toggleButton = screen.getByLabelText('Collapse sidebar');

      fireEvent.click(toggleButton);
      fireEvent.click(screen.getByLabelText('Expand sidebar'));
      fireEvent.click(screen.getByLabelText('Collapse sidebar'));

      expect(screen.getByLabelText('Expand sidebar')).toBeInTheDocument();
    });

    it('should maintain active menu item state after collapse/expand', () => {
      render(<Sidebar />);
      const dashboard = screen.getByText('Dashboard');
      const toggleButton = screen.getByLabelText('Collapse sidebar');

      fireEvent.click(dashboard);
      expect(dashboard).toHaveClass('font-semibold');

      fireEvent.click(toggleButton);
      fireEvent.click(screen.getByLabelText('Expand sidebar'));

      expect(dashboard).toHaveClass('font-semibold');
    });

    it('should render all icons for menu items', () => {
      render(<Sidebar />);
      const menuItems = screen
        .getAllByRole('generic')
        .filter((el) =>
          el.className.includes('flex items-center justify-center w-[2rem] h-[2rem]')
        );

      // 8 menu items + user avatar container
      expect(menuItems.length).toBeGreaterThanOrEqual(8);
    });
  });

  describe('Styling and Layout', () => {
    beforeEach(() => {
      render(<Sidebar />);
    });

    it('should apply transition classes', () => {
      const sidebar = screen.getByTestId('sidebar-container');
      expect(sidebar).toHaveClass('transition-all', 'duration-300');
    });

    it('should have proper height', () => {
      const sidebar = screen.getByTestId('sidebar-container');
      expect(sidebar).toHaveClass('h-screen');
    });

    it('should have overflow visible style', () => {
      const sidebar = screen.getByTestId('sidebar-container');
      expect(sidebar).toHaveStyle({ overflow: 'visible' });
    });

    it('should apply hover effects to menu items', () => {
      const dashboard = screen.getByText('Dashboard').closest('div');
      expect(dashboard).toHaveClass('hover:bg-bg-muted');
    });

    it('should change width classes when collapsing', () => {
      const sidebar = screen.getByTestId('sidebar-container');
      const toggleButton = screen.getByLabelText('Collapse sidebar');

      expect(sidebar).toHaveClass('w-[16.25rem]');

      fireEvent.click(toggleButton);

      expect(sidebar).toHaveClass('w-[5.625rem]');
    });
  });

  describe('Default Active State', () => {
    beforeEach(() => {
      render(<Sidebar />);
    });
    it('should have AI Starters as active item by default', () => {
      const aiStartersText = screen.getByText('AI Starters');

      const menuItem = aiStartersText.closest('button');
      expect(menuItem).toHaveAttribute('aria-current', 'page');
      expect(menuItem).toHaveAttribute('data-active', 'true');

      expect(aiStartersText).toHaveClass('font-semibold');
    });
  });
});
