import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { Dropdown, type DropdownOption } from './Dropdown';

describe('Dropdown Component', () => {
  const flatOptions: DropdownOption[] = [
    { id: '1', label: 'Option 1', value: 'opt1' },
    { id: '2', label: 'Option 2', value: 'opt2' },
    { id: '3', label: 'Option 3', value: 'opt3' },
  ];

  const nestedOptions: DropdownOption[] = [
    {
      id: 'cat1',
      label: 'Category 1',
      value: 'cat1',
      children: [
        { id: '1-1', label: 'Option 1.1', value: 'opt1-1' },
        { id: '1-2', label: 'Option 1.2', value: 'opt1-2' },
      ],
    },
    {
      id: 'cat2',
      label: 'Category 2',
      value: 'cat2',
      children: [
        { id: '2-1', label: 'Option 2.1', value: 'opt2-1' },
        {
          id: '2-2',
          label: 'Category 2.2',
          value: 'cat2-2',
          children: [{ id: '2-2-1', label: 'Option 2.2.1', value: 'opt2-2-1' }],
        },
      ],
    },
  ];

  describe('Nested Expand/Collapse Behavior', () => {
    it('should render nested options with collapsed state by default', () => {
      const onChange = vi.fn();
      render(<Dropdown options={nestedOptions} onChange={onChange} />);

      const trigger = screen.getByRole('combobox');
      fireEvent.click(trigger);

      // Category labels should be visible
      expect(screen.getByText('Category 1')).toBeInTheDocument();
      expect(screen.getByText('Category 2')).toBeInTheDocument();

      // Child options should not be visible initially
      expect(screen.queryByText('Option 1.1')).not.toBeInTheDocument();
      expect(screen.queryByText('Option 2.1')).not.toBeInTheDocument();
    });

    it('should expand category when clicked', async () => {
      const onChange = vi.fn();
      render(<Dropdown options={nestedOptions} onChange={onChange} />);

      const trigger = screen.getByRole('combobox');
      fireEvent.click(trigger);

      const category1 = screen.getByText('Category 1');
      fireEvent.click(category1);

      // Child options should now be visible
      await waitFor(() => {
        expect(screen.getByText('Option 1.1')).toBeInTheDocument();
        expect(screen.getByText('Option 1.2')).toBeInTheDocument();
      });
    });

    it('should collapse expanded category when clicked again', async () => {
      const onChange = vi.fn();
      render(<Dropdown options={nestedOptions} onChange={onChange} />);

      const trigger = screen.getByRole('combobox');
      fireEvent.click(trigger);

      const category1 = screen.getByText('Category 1');
      fireEvent.click(category1);

      await waitFor(() => {
        expect(screen.getByText('Option 1.1')).toBeInTheDocument();
      });

      // Click again to collapse
      fireEvent.click(category1);

      await waitFor(() => {
        expect(screen.queryByText('Option 1.1')).not.toBeInTheDocument();
      });
    });

    it('should expand nested categories recursively', async () => {
      const onChange = vi.fn();
      render(<Dropdown options={nestedOptions} onChange={onChange} />);

      const trigger = screen.getByRole('combobox');
      fireEvent.click(trigger);

      // Expand Category 2
      const category2 = screen.getByText('Category 2');
      fireEvent.click(category2);

      await waitFor(() => {
        expect(screen.getByText('Option 2.1')).toBeInTheDocument();
        expect(screen.getByText('Category 2.2')).toBeInTheDocument();
      });

      // Expand nested Category 2.2
      const category22 = screen.getByText('Category 2.2');
      fireEvent.click(category22);

      await waitFor(() => {
        expect(screen.getByText('Option 2.2.1')).toBeInTheDocument();
      });
    });
  });

  describe('Search Results Filtering', () => {
    it('should filter options when searchable is enabled', async () => {
      const onChange = vi.fn();
      render(<Dropdown options={flatOptions} onChange={onChange} searchable />);

      const trigger = screen.getByRole('combobox');
      fireEvent.click(trigger);

      const searchInput = screen.getByPlaceholderText('Search options...');
      expect(searchInput).toBeInTheDocument();

      // Type search query
      await userEvent.type(searchInput, 'Option 1');

      // Only matching option should be visible
      expect(screen.getByText('Option 1')).toBeInTheDocument();
      expect(screen.queryByText('Option 2')).not.toBeInTheDocument();
      expect(screen.queryByText('Option 3')).not.toBeInTheDocument();
    });

    it('should filter nested options when searching', async () => {
      const onChange = vi.fn();
      render(<Dropdown options={nestedOptions} onChange={onChange} searchable />);

      const trigger = screen.getByRole('combobox');
      fireEvent.click(trigger);

      const searchInput = screen.getByPlaceholderText('Search options...');
      await userEvent.type(searchInput, '1.1');

      // Should show matching nested option and its parent
      await waitFor(() => {
        expect(screen.getByText('Category 1')).toBeInTheDocument();
        expect(screen.getByText('Option 1.1')).toBeInTheDocument();
      });

      expect(screen.queryByText('Category 2')).not.toBeInTheDocument();
    });

    it('should show "No results found" when search has no matches', async () => {
      const onChange = vi.fn();
      render(<Dropdown options={flatOptions} onChange={onChange} searchable />);

      const trigger = screen.getByRole('combobox');
      fireEvent.click(trigger);

      const searchInput = screen.getByPlaceholderText('Search options...');
      await userEvent.type(searchInput, 'NonExistent');

      await waitFor(() => {
        expect(screen.getByText('No results found')).toBeInTheDocument();
      });
    });

    it('should not show search input when searchable is false', () => {
      const onChange = vi.fn();
      render(<Dropdown options={flatOptions} onChange={onChange} searchable={false} />);

      const trigger = screen.getByRole('combobox');
      fireEvent.click(trigger);

      expect(screen.queryByPlaceholderText('Search options...')).not.toBeInTheDocument();
    });
  });

  describe('Keyboard Navigation + Selection', () => {
    it('should open dropdown on ArrowDown key', () => {
      const onChange = vi.fn();
      render(<Dropdown options={flatOptions} onChange={onChange} />);

      const trigger = screen.getByRole('combobox');
      trigger.focus();
      fireEvent.keyDown(trigger, { key: 'ArrowDown' });

      expect(screen.getByRole('listbox')).toBeInTheDocument();
    });

    it('should navigate options with ArrowDown and ArrowUp', async () => {
      const onChange = vi.fn();
      render(<Dropdown options={flatOptions} onChange={onChange} />);

      const trigger = screen.getByRole('combobox');
      trigger.focus();
      fireEvent.keyDown(trigger, { key: 'ArrowDown' });

      await waitFor(() => {
        expect(screen.getByRole('listbox')).toBeInTheDocument();
      });

      // First option should be highlighted
      const option1 = screen.getByText('Option 1');
      expect(option1).toHaveClass('bg-bg-hover');

      // Press ArrowDown to move to next option
      fireEvent.keyDown(trigger, { key: 'ArrowDown' });

      await waitFor(() => {
        const option2 = screen.getByText('Option 2');
        expect(option2).toHaveClass('bg-bg-hover');
      });
    });

    it('should select option on Enter key', async () => {
      const onChange = vi.fn();
      render(<Dropdown options={flatOptions} onChange={onChange} />);

      const trigger = screen.getByRole('combobox');
      trigger.focus();
      fireEvent.keyDown(trigger, { key: 'ArrowDown' });

      await waitFor(() => {
        expect(screen.getByRole('listbox')).toBeInTheDocument();
      });

      // Press Enter to select first option
      fireEvent.keyDown(trigger, { key: 'Enter' });

      expect(onChange).toHaveBeenCalledWith('opt1', flatOptions[0]);
    });

    it('should close dropdown on Escape key', async () => {
      const onChange = vi.fn();
      render(<Dropdown options={flatOptions} onChange={onChange} />);

      const trigger = screen.getByRole('combobox');
      trigger.focus();
      fireEvent.keyDown(trigger, { key: 'ArrowDown' });

      await waitFor(() => {
        expect(screen.getByRole('listbox')).toBeInTheDocument();
      });

      fireEvent.keyDown(trigger, { key: 'Escape' });

      await waitFor(() => {
        expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
      });
    });

    it('should expand/collapse nested options with Enter key', async () => {
      const onChange = vi.fn();
      render(<Dropdown options={nestedOptions} onChange={onChange} />);

      const trigger = screen.getByRole('combobox');
      trigger.focus();
      fireEvent.keyDown(trigger, { key: 'ArrowDown' });

      await waitFor(() => {
        expect(screen.getByRole('listbox')).toBeInTheDocument();
      });

      // Category 1 should be highlighted
      const category1 = screen.getByText('Category 1');
      expect(category1).toHaveClass('bg-bg-hover');

      // Press Enter to expand
      fireEvent.keyDown(trigger, { key: 'Enter' });

      await waitFor(() => {
        expect(screen.getByText('Option 1.1')).toBeInTheDocument();
      });
    });
  });

  describe('Single-Leaf Auto-Select', () => {
    it('should auto-select when there is only one leaf option', () => {
      const onChange = vi.fn();
      const singleOption: DropdownOption[] = [{ id: '1', label: 'Only Option', value: 'only' }];

      render(<Dropdown options={singleOption} onChange={onChange} />);

      // onChange should be called automatically
      expect(onChange).toHaveBeenCalledWith('only', singleOption[0]);
    });

    it('should auto-select single leaf option in nested structure', () => {
      const onChange = vi.fn();
      const singleLeafNested: DropdownOption[] = [
        {
          id: 'cat1',
          label: 'Category',
          value: 'cat1',
          children: [{ id: '1', label: 'Only Leaf', value: 'only-leaf' }],
        },
      ];

      render(<Dropdown options={singleLeafNested} onChange={onChange} />);

      const firstChild = singleLeafNested[0].children?.[0];
      if (!firstChild) {
        throw new Error('Expected firstChild to be defined');
      }
      expect(onChange).toHaveBeenCalledWith('only-leaf', firstChild);
    });

    it('should not auto-select when there are multiple options', () => {
      const onChange = vi.fn();
      render(<Dropdown options={flatOptions} onChange={onChange} />);

      // onChange should not be called automatically
      expect(onChange).not.toHaveBeenCalled();
    });

    it('should not auto-select when single option is disabled', () => {
      const onChange = vi.fn();
      const singleDisabled: DropdownOption[] = [
        { id: '1', label: 'Disabled Option', value: 'disabled', disabled: true },
      ];

      render(<Dropdown options={singleDisabled} onChange={onChange} />);

      expect(onChange).not.toHaveBeenCalled();
    });

    it('should not auto-select when dropdown is disabled', () => {
      const onChange = vi.fn();
      const singleOption: DropdownOption[] = [{ id: '1', label: 'Only Option', value: 'only' }];

      render(<Dropdown options={singleOption} onChange={onChange} disabled />);

      expect(onChange).not.toHaveBeenCalled();
    });
  });

  describe('Accessibility', () => {
    it('should set aria-controls when id is provided', () => {
      const onChange = vi.fn();
      render(<Dropdown options={flatOptions} onChange={onChange} id="test-dropdown" />);

      const trigger = screen.getByRole('combobox');
      expect(trigger).toHaveAttribute('aria-controls', 'test-dropdown-listbox');
    });

    it('should set id on listbox when id is provided', async () => {
      const onChange = vi.fn();
      render(<Dropdown options={flatOptions} onChange={onChange} id="test-dropdown" />);

      const trigger = screen.getByRole('combobox');
      fireEvent.click(trigger);

      await waitFor(() => {
        const listbox = screen.getByRole('listbox');
        expect(listbox).toHaveAttribute('id', 'test-dropdown-listbox');
      });
    });
  });
});
