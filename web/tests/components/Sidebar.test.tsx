import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';

import Sidebar from '../../src/components/Sidebar';

describe('Sidebar Component', () => {
  beforeEach(() => {
    render(<Sidebar />);
  });

  describe('Initial Rendering', () => {
    it('should render the sidebar', () => {
      const sidebar = screen.getByAltText('Reinvention AI');
      expect(sidebar).toBeInTheDocument();
    });

    it('should render the logo image', () => {
      const logo = screen.getByAltText('Reinvention AI');
      expect(logo).toHaveClass('h-6');
    });

    it('should render all menu items', () => {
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

    it('should render Recent Chats section', () => {
      expect(screen.getByText('Recent Chats')).toBeInTheDocument();
    });

    it('should have AI Starters as active item by default', () => {
      const aiStartersText = screen.getByText('AI Starters');
      expect(aiStartersText).toHaveClass('font-bold');
    });
  });

  describe('Collapse/Expand Functionality', () => {
    it('should render collapse toggle button', () => {
      const toggleButton = screen.getByTitle('Collapse Sidebar');
      expect(toggleButton).toBeInTheDocument();
    });

    it('should toggle sidebar collapse state when button is clicked', () => {
      const toggleButton = screen.getByTitle('Collapse Sidebar');

      fireEvent.click(toggleButton);

      expect(screen.getByTitle('Expand Sidebar')).toBeInTheDocument();

      fireEvent.click(screen.getByTitle('Expand Sidebar'));

      expect(screen.getByTitle('Collapse Sidebar')).toBeInTheDocument();
    });

    it('should hide Recent Chats section when collapsed', () => {
      const toggleButton = screen.getByTitle('Collapse Sidebar');

      expect(screen.getByText('Recent Chats')).toBeInTheDocument();

      fireEvent.click(toggleButton);

      expect(screen.queryByText('Recent Chats')).not.toBeInTheDocument();
    });

    it('should hide user details when collapsed', () => {
      const toggleButton = screen.getByTitle('Collapse Sidebar');

      // Verify user details are visible initially
      expect(screen.getByText('Matthew Hogger')).toBeVisible();
      expect(screen.getByText('Solution Architect')).toBeVisible();

      // Collapse the sidebar
      fireEvent.click(toggleButton);

      // Verify user details are not visible after collapsing
      expect(screen.queryByText('Matthew Hogger')).not.toBeInTheDocument();
      expect(screen.queryByText('Solution Architect')).not.toBeInTheDocument();
    });
  });

  describe('Menu Item Interaction', () => {
    it('should change active item when clicking on a menu item', () => {
      const dashboardItem = screen.getByText('Dashboard');

      fireEvent.click(dashboardItem);

      expect(dashboardItem).toHaveClass('font-bold');
    });

    it('should update active item from AI Starters to Actions', () => {
      const aiStarters = screen.getByText('AI Starters');
      const actions = screen.getByText('Actions');

      expect(aiStarters).toHaveClass('font-bold');
      expect(actions).not.toHaveClass('font-bold');

      fireEvent.click(actions);

      expect(actions).toHaveClass('font-bold');
      expect(aiStarters).not.toHaveClass('font-bold');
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
        expect(item).toHaveClass('font-bold');
      });
    });

    it('should render 8 menu items', () => {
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

      menuItems.forEach((item) => {
        expect(screen.getByText(item)).toBeInTheDocument();
      });
    });
  });

  describe('Styling and Layout', () => {
    it('should have correct initial width when expanded', () => {
      const sidebar = screen.getByAltText('Reinvention AI').closest('.sidebar-container');
      expect(sidebar).toHaveClass('w-[260px]');
    });

    it('should change width when collapsed', () => {
      const sidebar = screen.getByAltText('Reinvention AI').closest('.sidebar-container');
      const toggleButton = screen.getByTitle('Collapse Sidebar');

      fireEvent.click(toggleButton);

      expect(sidebar).toHaveClass('w-[90px]');
    });

    it('should have transition classes for smooth animation', () => {
      const sidebar = screen.getByAltText('Reinvention AI').closest('.sidebar-container');
      expect(sidebar).toHaveClass('transition-all', 'duration-300');
    });
  });

  describe('Accessibility', () => {
    it('should have proper alt text for images', () => {
      expect(screen.getByAltText('Reinvention AI')).toBeInTheDocument();
      expect(screen.getByAltText('User')).toBeInTheDocument();
    });

    it('should have title attribute on toggle button', () => {
      const toggleButton = screen.getByTitle('Collapse Sidebar');
      expect(toggleButton).toHaveAttribute('title');
    });

    it('should update toggle button title when state changes', () => {
      const toggleButton = screen.getByTitle('Collapse Sidebar');

      fireEvent.click(toggleButton);
      expect(screen.getByTitle('Expand Sidebar')).toBeInTheDocument();

      fireEvent.click(screen.getByTitle('Expand Sidebar'));
      expect(screen.getByTitle('Collapse Sidebar')).toBeInTheDocument();
    });
  });

  describe('Icon Rendering', () => {
    it('should render correct number of menu items with icons', () => {
      // Use screen.getAllByRole to target buttons (menu items)
      const menuButtons = screen.getAllByRole('button', {
        name: /ai starters|dashboard|actions|reinvent|discover|ai build|agent store|start chat/i,
      });
      expect(menuButtons.length).toBeGreaterThanOrEqual(8);

      // Verify each button contains an icon
      menuButtons.forEach((button) => {
        // Check for an element with the class 'w-8' inside the button
        const icon = button.querySelector('.w-8');
        expect(icon).toBeInTheDocument();
      });
    });

    it('should highlight active item icon with gradient', () => {
      const aiStartersText = screen.getByText('AI Starters');
      const iconContainer = aiStartersText.previousElementSibling;

      expect(iconContainer).toHaveClass('bg-gradient-to-b');
    });
  });

  describe('Edge Cases', () => {
    it('should handle rapid toggle clicks', () => {
      const toggleButton = screen.getByTitle('Collapse Sidebar');

      fireEvent.click(toggleButton);
      fireEvent.click(screen.getByTitle('Expand Sidebar'));
      fireEvent.click(screen.getByTitle('Collapse Sidebar'));

      expect(screen.getByTitle('Expand Sidebar')).toBeInTheDocument();
    });

    it('should maintain active state after collapse/expand', () => {
      const dashboard = screen.getByText('Dashboard');
      const toggleButton = screen.getByTitle('Collapse Sidebar');

      fireEvent.click(dashboard);
      expect(dashboard).toHaveClass('font-bold');

      fireEvent.click(toggleButton);
      fireEvent.click(screen.getByTitle('Expand Sidebar'));

      expect(dashboard).toHaveClass('font-bold');
    });
  });
});
