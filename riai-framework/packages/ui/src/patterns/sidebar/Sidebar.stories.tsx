import React from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { Sidebar } from './Sidebar';

// Minimal stand-in for SidebarNavItem — avoids a react-router-dom dependency
// in this package. Real apps use @riai/canvas-shell SidebarNavItem with NavLink.
const NavItem: React.FC<{ icon: string; label: string; active?: boolean }> = ({
  icon,
  label,
  active,
}) => (
  <a
    href="#"
    onClick={(e) => e.preventDefault()}
    className={['canvas-sidebar__item', active ? 'canvas-sidebar__item--active' : '']
      .filter(Boolean)
      .join(' ')}
  >
    <span className="canvas-sidebar__icon" aria-hidden="true">
      {icon}
    </span>
    <span className="canvas-sidebar__label">{label}</span>
  </a>
);

const defaultNav = (
  <>
    <NavItem icon="🏠" label="Home" active />
    <NavItem icon="📊" label="Dashboard" />
    <NavItem icon="🛒" label="Marketplace" />
    <NavItem icon="🤖" label="Agents" />
    <NavItem icon="⭐" label="Favourites" />
  </>
);

const mockUser = { name: 'Billy Criddle', email: 'billy.j.criddle@accenture.com' };

const meta: Meta<typeof Sidebar> = {
  title: 'Patterns/Sidebar',
  component: Sidebar,
  parameters: {
    layout: 'fullscreen',
  },
  args: {
    nav: defaultNav,
    user: mockUser,
    onSignOut: () => alert('Sign out'),
    onProfileClick: () => alert('Profile'),
    storageKey: 'storybook-sidebar-collapsed',
  },
};

export default meta;
type Story = StoryObj<typeof Sidebar>;

export const Default: Story = {};

export const WithScrollContent: Story = {
  args: {
    children: (
      <div style={{ padding: '8px 0' }}>
        <p
          style={{
            fontSize: 10,
            fontWeight: 600,
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
            color: 'var(--color-text-tertiary)',
            padding: '4px 8px 8px',
          }}
        >
          Projects
        </p>
        {['Reinvention AI', 'Canvas Framework', 'Agent Studio', 'Data Pipeline'].map((name) => (
          <button
            key={name}
            type="button"
            style={{
              display: 'flex',
              width: '100%',
              alignItems: 'center',
              gap: 8,
              padding: '6px 8px',
              background: 'none',
              border: 'none',
              borderRadius: 6,
              cursor: 'pointer',
              fontSize: 13,
              color: 'var(--color-text-primary)',
              textAlign: 'left',
            }}
            onMouseOver={(e) =>
              ((e.currentTarget as HTMLElement).style.background = 'var(--color-bg-muted)')
            }
            onMouseOut={(e) =>
              ((e.currentTarget as HTMLElement).style.background = 'none')
            }
          >
            <span style={{ fontSize: 14 }}>📁</span>
            {name}
          </button>
        ))}
      </div>
    ),
  },
};

export const NoUser: Story = {
  args: {
    user: undefined,
    onSignOut: undefined,
    onProfileClick: undefined,
  },
};

export const NoNav: Story = {
  args: {
    nav: undefined,
  },
};
