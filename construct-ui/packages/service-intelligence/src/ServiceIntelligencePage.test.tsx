import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { ServiceIntelligencePage } from './ServiceIntelligencePage';

vi.mock('@riai/canvas-ui', () => ({
  CalendarIcon: () => <span aria-hidden>calendar-icon</span>,
  SparklesIcon: () => <span aria-hidden>sparkles-icon</span>,
  AlertTriangleIcon: () => <span aria-hidden>alert-icon</span>,
  ClipboardIcon: () => <span aria-hidden>clipboard-icon</span>,
  Sliders04Icon: () => <span aria-hidden>sliders-icon</span>,
  ArchiveIcon: () => <span aria-hidden>archive-icon</span>,
  BookmarkIcon: () => <span aria-hidden>bookmark-icon</span>,
  BotIcon: () => <span aria-hidden>bot-icon</span>,
  ChatIcon: () => <span aria-hidden>chat-icon</span>,
  ChevronDownIcon: () => <span aria-hidden>chevron-down-icon</span>,
  DoubleChevronLeftIcon: () => <span aria-hidden>double-chevron-left-icon</span>,
  SettingsRefreshIcon: () => <span aria-hidden>settings-refresh-icon</span>,
  UsersIcon: () => <span aria-hidden>users-icon</span>,
  useToast: () => ({
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  }),
}));

describe('ServiceIntelligencePage', () => {
  it('renders tab bar and shows Overview content by default', () => {
    render(<ServiceIntelligencePage />);

    expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('heading', { name: "My team's tickets" })).toBeInTheDocument();
  });

  it('switches to Incidents tab content', () => {
    render(<ServiceIntelligencePage />);

    fireEvent.click(screen.getByRole('tab', { name: 'Incidents' }));

    expect(screen.getByRole('tab', { name: 'Incidents' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('heading', { name: 'Incidents' })).toBeInTheDocument();
  });

  it('opens incident details when an incident row is clicked and can return to the list', () => {
    render(<ServiceIntelligencePage />);

    fireEvent.click(screen.getByRole('tab', { name: 'Incidents' }));
    fireEvent.click(screen.getByText('INC0010052'));

    expect(screen.getByRole('button', { name: 'Back to incidents' })).toBeInTheDocument();
    expect(screen.getByText('Goods receipt posting failure')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Back to incidents' }));

    expect(screen.getByRole('heading', { name: 'Incidents' })).toBeInTheDocument();
  });
});