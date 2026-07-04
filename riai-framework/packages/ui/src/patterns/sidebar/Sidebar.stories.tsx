import React, { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react";
import { Sidebar } from "./Sidebar";
import { SidebarSection } from "./SidebarSection";
import { SidebarListItem } from "./SidebarListItem";
import {
  Star01,
  Home01,
  Grid01,
  Folder,
  Users01,
  Heart,
  MessageSquare01,
  FolderCheck,
  FolderPlus,
  DotsHorizontal,
  Plus,
} from "@untitledui/icons";
import "./styles.css";

// ── Nav item stand-in ─────────────────────────────────────────────────────────
// Avoids a react-router-dom dep in this package.
// Real apps use @riai/canvas-shell SidebarNavItem with NavLink.
const NavItem: React.FC<{
  icon: React.ReactNode;
  label: string;
  active?: boolean;
  onClick?: () => void;
}> = ({ icon, label, active, onClick }) => (
  <a
    href="#"
    onClick={(e) => {
      e.preventDefault();
      onClick?.();
    }}
    className={[
      "canvas-sidebar__item",
      active ? "canvas-sidebar__item--active" : "",
    ]
      .filter(Boolean)
      .join(" ")}
  >
    <span className="canvas-sidebar__icon" aria-hidden="true">
      {icon}
    </span>
    <span className="canvas-sidebar__label">{label}</span>
  </a>
);

// ── Shared fixtures ───────────────────────────────────────────────────────────
const mockUser = {
  name: "Melinda Hogger",
  email: "melinda.hogger@accenture.com",
  subtitle: "Solution Architect",
};

// Icon color matching Figma design — fg-quaternary (neutral-500 / #64748b)
const iconClass = "w-5 h-5 text-[var(--color-fg-quaternary)]";
const iconClassSm = "w-4 h-4 text-[var(--color-fg-quaternary)]";

const defaultNav = (
  <>
    <NavItem icon={<Star01 className={iconClass} />} label="New chat" active />
    <NavItem icon={<Home01 className={iconClass} />} label="Dashboard" />
    <NavItem icon={<Grid01 className={iconClass} />} label="Marketplace" />
    <NavItem icon={<Folder className={iconClass} />} label="Projects" />
    <NavItem icon={<Users01 className={iconClass} />} label="Agents" />
    <NavItem icon={<Heart className={iconClass} />} label="Favorites" />
  </>
);

const mockProjects = ["Reinvention AI", "Canvas Framework", "Agent Studio"];
const mockChats = [
  { id: "1", title: "Enterprise resilience strategy", active: true },
  { id: "2", title: "Cost take-out opportunities" },
  { id: "3", title: "Whitespace growth analysis" },
  { id: "4", title: "" },
  { id: "5", title: "Supply chain optimisation" },
];

const MoreButton: React.FC = () => (
  <button
    type="button"
    className="canvas-sidebar-list-item__menu-trigger"
    onClick={(e) => e.stopPropagation()}
    aria-label="More options"
  >
    <DotsHorizontal className={iconClassSm} />
  </button>
);

// ── Full RIAI-like scrollable content ─────────────────────────────────────────
const FullContent: React.FC<{ activeChat?: string }> = ({
  activeChat = "1",
}) => (
  <>
    <SidebarSection
      title="Projects"
      headerAction={
        <button
          type="button"
          className="canvas-sidebar-section__add-btn"
          aria-label="New project"
          onClick={() => alert("New project")}
        >
          <Plus className={iconClassSm} />
        </button>
      }
    >
      {mockProjects.map((name) => (
        <SidebarListItem
          key={name}
          icon={<FolderCheck className={iconClass} />}
          label={name}
          trailing={<MoreButton />}
          onClick={() => alert(`Open project: ${name}`)}
        />
      ))}
    </SidebarSection>

    <SidebarSection title="Recent Chats">
      {mockChats.map((chat) => (
        <SidebarListItem
          key={chat.id}
          icon={<MessageSquare01 className={iconClass} />}
          label={chat.title || "Untitled"}
          isActive={chat.id === activeChat}
          trailing={<MoreButton />}
          onClick={() => alert(`Open chat: ${chat.id}`)}
        />
      ))}
    </SidebarSection>

    <SidebarSection title="Archived" defaultOpen={false}>
      <SidebarListItem
        icon={<Folder className={iconClass} />}
        label="Old project alpha"
        muted
      />
      <SidebarListItem
        icon={<Folder className={iconClass} />}
        label="Legacy migration"
        muted
      />
    </SidebarSection>
  </>
);

// ── Meta ──────────────────────────────────────────────────────────────────────
const meta: Meta<typeof Sidebar> = {
  title: "Patterns/Sidebar",
  component: Sidebar,
  parameters: {
    layout: "fullscreen",
  },
  decorators: [
    (Story) => (
      <div
        style={{
          display: "flex",
          height: "100vh",
          background: "var(--color-bg-canvas)",
        }}
      >
        <Story />
        <div
          style={{
            flex: 1,
            padding: 32,
            color: "var(--color-text-secondary)",
            fontSize: 14,
          }}
        >
          Page content area
        </div>
      </div>
    ),
  ],
  args: {
    nav: defaultNav,
    user: mockUser,
    onSignOut: () => alert("Sign out"),
    onProfileClick: () => alert("Profile"),
    storageKey: "storybook-sidebar-collapsed",
  },
};

export default meta;
type Story = StoryObj<typeof Sidebar>;

// ── Stories ───────────────────────────────────────────────────────────────────

/** Nav only — no data sections. Matches the minimal shell default. */
export const Default: Story = {};

/** Full RIAI product sidebar: Projects, Recent Chats, and Archived sections. */
export const WithDataSections: Story = {
  args: {
    children: <FullContent />,
  },
};

/** Active chat highlighted; "Untitled" fallback shown for empty-title chat. */
export const ActiveChat: Story = {
  args: {
    children: <FullContent activeChat="4" />,
  },
};

/** Collapsed state — icon rail only; labels and data sections hidden. */
export const Collapsed: Story = {
  decorators: [
    (Story) => (
      <div
        style={{
          display: "flex",
          height: "100vh",
          background: "var(--color-bg-canvas)",
        }}
      >
        {/* Force collapsed via localStorage before mount */}
        {(() => {
          localStorage.setItem("storybook-sidebar-collapsed-c", "true");
          return null;
        })()}
        <Story />
      </div>
    ),
  ],
  args: {
    storageKey: "storybook-sidebar-collapsed-c",
    children: <FullContent />,
  },
};

/** User footer with subtitle line (job title / role) shown below the display name. */
export const WithSubtitle: Story = {
  args: {
    user: {
      name: "Melinda Hogger",
      email: "melinda.hogger@accenture.com",
      subtitle: "Solution Architect",
    },
    children: <FullContent />,
  },
};

/** No subtitle — falls back to showing the email address. */
export const WithEmailFallback: Story = {
  args: {
    user: {
      name: "Melinda Hogger",
      email: "melinda.hogger@accenture.com",
    },
    children: <FullContent />,
  },
};

/** SidebarSection component in isolation — collapsed/expanded toggle. */
export const SectionComponent: Story = {
  render: () => (
    <div
      style={{
        width: 248,
        padding: "8px 12px",
        background: "var(--color-bg-default)",
      }}
    >
      <SidebarSection
        title="Projects"
        headerAction={
          <button
            type="button"
            className="canvas-sidebar-section__add-btn"
            onClick={() => alert("New")}
            aria-label="New project"
          >
            <Plus className={iconClassSm} />
          </button>
        }
      >
        <SidebarListItem
          icon={<FolderCheck className={iconClass} />}
          label="Reinvention AI"
          trailing={<MoreButton />}
        />
        <SidebarListItem
          icon={<FolderCheck className={iconClass} />}
          label="Canvas Framework"
          isActive
          trailing={<MoreButton />}
        />
        <SidebarListItem
          icon={<FolderCheck className={iconClass} />}
          label="Agent Studio"
          trailing={<MoreButton />}
        />
      </SidebarSection>

      <SidebarSection title="Recent Chats">
        <SidebarListItem
          icon={<MessageSquare01 className={iconClass} />}
          label="Enterprise resilience strategy"
          isActive
          trailing={<MoreButton />}
        />
        <SidebarListItem
          icon={<MessageSquare01 className={iconClass} />}
          label="Cost take-out analysis"
          trailing={<MoreButton />}
        />
        <SidebarListItem
          icon={<MessageSquare01 className={iconClass} />}
          label="Untitled"
          trailing={<MoreButton />}
        />
        <SidebarListItem
          icon={<MessageSquare01 className={iconClass} />}
          label="Supply chain audit"
          indent
          trailing={<MoreButton />}
        />
      </SidebarSection>

      <SidebarSection title="Archived" defaultOpen={false}>
        <SidebarListItem
          icon={<Folder className={iconClass} />}
          label="Old project alpha"
          muted
        />
      </SidebarSection>
    </div>
  ),
  parameters: { layout: "centered" },
  decorators: [],
};

/** SidebarListItem component in isolation — all variant states. */
export const ListItemVariants: Story = {
  render: () => (
    <div
      style={{
        width: 248,
        padding: 8,
        background: "var(--color-bg-default)",
        display: "flex",
        flexDirection: "column",
        gap: 2,
      }}
    >
      <SidebarListItem
        icon={<MessageSquare01 className={iconClass} />}
        label="Default item"
      />
      <SidebarListItem
        icon={<MessageSquare01 className={iconClass} />}
        label="Active item"
        isActive
      />
      <SidebarListItem
        icon={<MessageSquare01 className={iconClass} />}
        label="With trailing action"
        trailing={<MoreButton />}
      />
      <SidebarListItem
        icon={<MessageSquare01 className={iconClass} />}
        label="Muted / archived"
        muted
      />
      <SidebarListItem
        icon={<MessageSquare01 className={iconClass} />}
        label="Indented (child of project)"
        indent
      />
      <SidebarListItem
        icon={<MessageSquare01 className={iconClass} />}
        label="Active + indented"
        isActive
        indent
      />
      <SidebarListItem label="No icon" />
    </div>
  ),
  parameters: { layout: "centered" },
  decorators: [],
};

/** Skeleton loading state — shown while data sections are fetching. */
export const SkeletonLoading: Story = {
  args: {
    children: (
      <div style={{ padding: "8px 0" }}>
        {[80, 60, 90, 55, 70, 65].map((w, i) => (
          <div key={i} className="canvas-sidebar-skeleton-row">
            <div className="canvas-sidebar-skeleton-icon" />
            <div
              className="canvas-sidebar-skeleton-text"
              style={{ maxWidth: `${w}%` }}
            />
          </div>
        ))}
      </div>
    ),
  },
};

/** No user — hides the footer avatar/profile button entirely. */
export const NoUser: Story = {
  args: {
    user: undefined,
    onSignOut: undefined,
    onProfileClick: undefined,
    children: <FullContent />,
  },
};
