// @vitest-environment jsdom
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { Sidebar } from './Sidebar';

const store: Record<string, string> = {};
const localStorageMock = {
  getItem: (key: string) => store[key] ?? null,
  setItem: (key: string, value: string) => { store[key] = String(value); },
  removeItem: (key: string) => { delete store[key]; },
  clear: () => { Object.keys(store).forEach((k) => delete store[k]); },
  key: (i: number) => Object.keys(store)[i] ?? null,
  get length() { return Object.keys(store).length; },
};

beforeAll(() => {
  vi.stubGlobal('localStorage', localStorageMock);
});

beforeEach(() => {
  localStorageMock.clear();
});

describe('Sidebar', () => {
  it('renders without crashing', () => {
    const { container } = render(<Sidebar />);
    expect(container.querySelector('.canvas-sidebar')).toBeInTheDocument();
  });

  it('renders as an aside landmark', () => {
    render(<Sidebar />);
    expect(screen.getByRole('complementary')).toBeInTheDocument();
  });

  it('is expanded by default', () => {
    const { container } = render(<Sidebar />);
    expect(container.querySelector('.canvas-sidebar--collapsed')).not.toBeInTheDocument();
  });

  it('starts collapsed when localStorage has "true"', () => {
    localStorage.setItem('canvas-sidebar-collapsed', 'true');
    const { container } = render(<Sidebar />);
    expect(container.querySelector('.canvas-sidebar--collapsed')).toBeInTheDocument();
  });

  it('uses a custom storageKey', () => {
    localStorage.setItem('my-app-sidebar', 'true');
    const { container } = render(<Sidebar storageKey="my-app-sidebar" />);
    expect(container.querySelector('.canvas-sidebar--collapsed')).toBeInTheDocument();
  });

  it('toggles collapse when the collapse button is clicked', () => {
    const { container } = render(<Sidebar />);
    fireEvent.click(screen.getByRole('button', { name: /collapse sidebar/i }));
    expect(container.querySelector('.canvas-sidebar--collapsed')).toBeInTheDocument();
  });

  it('expands again on second toggle', () => {
    const { container } = render(<Sidebar />);
    const btn = screen.getByRole('button', { name: /collapse sidebar/i });
    fireEvent.click(btn);
    fireEvent.click(screen.getByRole('button', { name: /expand sidebar/i }));
    expect(container.querySelector('.canvas-sidebar--collapsed')).not.toBeInTheDocument();
  });

  it('persists collapse state to localStorage', () => {
    render(<Sidebar />);
    fireEvent.click(screen.getByRole('button', { name: /collapse sidebar/i }));
    expect(localStorage.getItem('canvas-sidebar-collapsed')).toBe('true');
  });

  it('renders nav slot', () => {
    render(<Sidebar nav={<ul aria-label="main nav"><li>Home</li></ul>} />);
    expect(screen.getByRole('list', { name: 'main nav' })).toBeInTheDocument();
  });

  it('renders children in scroll area', () => {
    render(<Sidebar><p>Scrollable content</p></Sidebar>);
    expect(screen.getByText('Scrollable content')).toBeInTheDocument();
  });

  it('adds has-scroll class when children are provided', () => {
    const { container } = render(<Sidebar><p>content</p></Sidebar>);
    expect(container.querySelector('.canvas-sidebar--has-scroll')).toBeInTheDocument();
  });

  it('renders the user name in the footer', () => {
    render(<Sidebar user={{ name: 'Jane Doe', email: 'jane@example.com' }} />);
    expect(screen.getByText('Jane Doe')).toBeInTheDocument();
  });

  it('renders the user email in the footer', () => {
    render(<Sidebar user={{ name: 'Jane', email: 'jane@example.com' }} />);
    expect(screen.getByText('jane@example.com')).toBeInTheDocument();
  });

  it('uses email as display name when name is absent', () => {
    render(<Sidebar user={{ email: 'only@email.com' }} />);
    expect(screen.getByTitle('only@email.com')).toBeInTheDocument();
  });

  it('shows "Account" when no user info is provided but onSignOut is', () => {
    render(<Sidebar onSignOut={vi.fn()} />);
    expect(screen.getByTitle('Account')).toBeInTheDocument();
  });

  it('opens user menu when the user button is clicked', () => {
    render(<Sidebar user={{ name: 'Jane' }} onSignOut={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /jane/i }));
    expect(screen.getByRole('menu')).toBeInTheDocument();
  });

  it('shows the Sign out option in the menu', () => {
    render(<Sidebar user={{ name: 'Jane' }} onSignOut={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /jane/i }));
    expect(screen.getByRole('menuitem', { name: /sign out/i })).toBeInTheDocument();
  });

  it('calls onSignOut when Sign out is clicked', () => {
    const onSignOut = vi.fn();
    render(<Sidebar user={{ name: 'Jane' }} onSignOut={onSignOut} />);
    fireEvent.click(screen.getByRole('button', { name: /jane/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /sign out/i }));
    expect(onSignOut).toHaveBeenCalledOnce();
  });

  it('closes the user menu after sign out is clicked', () => {
    render(<Sidebar user={{ name: 'Jane' }} onSignOut={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /jane/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /sign out/i }));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('shows the Profile option when onProfileClick is provided', () => {
    render(<Sidebar user={{ name: 'Jane' }} onProfileClick={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /jane/i }));
    expect(screen.getByRole('menuitem', { name: /profile/i })).toBeInTheDocument();
  });

  it('calls onProfileClick when Profile is clicked', () => {
    const onProfileClick = vi.fn();
    render(<Sidebar user={{ name: 'Jane' }} onProfileClick={onProfileClick} />);
    fireEvent.click(screen.getByRole('button', { name: /jane/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /profile/i }));
    expect(onProfileClick).toHaveBeenCalledOnce();
  });

  it('closes menu when clicking outside', () => {
    render(
      <div>
        <Sidebar user={{ name: 'Jane' }} onSignOut={vi.fn()} />
        <button>Outside</button>
      </div>,
    );
    fireEvent.click(screen.getByRole('button', { name: /jane/i }));
    expect(screen.getByRole('menu')).toBeInTheDocument();
    fireEvent.mouseDown(screen.getByRole('button', { name: /outside/i }));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('does not render the user section when no user/signout/profile props', () => {
    render(<Sidebar />);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(screen.queryByTitle('Account')).not.toBeInTheDocument();
  });
});
