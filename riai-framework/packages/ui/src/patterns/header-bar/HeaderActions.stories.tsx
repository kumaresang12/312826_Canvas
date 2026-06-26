import React, { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react";
import { ThemeToggleButton } from "./ThemeToggleButton";
import { NotificationBell } from "./NotificationBell";
import { SettingsButton } from "./SettingsButton";
import { SupportIcon } from "./SupportIcon";
import { cx } from "../../utils/cx";

/* ─────────────────────────────────────────────────────────────────────────────
   ThemeToggleButton Stories
   ───────────────────────────────────────────────────────────────────────────── */

const themeMeta: Meta<typeof ThemeToggleButton> = {
  title: "Patterns/Header Actions/ThemeToggleButton",
  component: ThemeToggleButton,
  parameters: { layout: "centered" },
  tags: ["autodocs"],
};

export default themeMeta;
type ThemeStory = StoryObj<typeof ThemeToggleButton>;

export const LightMode: ThemeStory = {
  args: {
    mode: "light",
    onToggle: () => {},
  },
};

export const DarkMode: ThemeStory = {
  args: {
    mode: "dark",
    onToggle: () => {},
  },
};

export const Interactive: ThemeStory = {
  render: () => {
    const [mode, setMode] = useState<"light" | "dark">("light");
    return (
      <div className="flex items-center gap-4">
        <ThemeToggleButton
          mode={mode}
          onToggle={() => setMode((m) => (m === "light" ? "dark" : "light"))}
        />
        <span className="text-sm text-text-secondary">Current: {mode}</span>
      </div>
    );
  },
};

/* ─────────────────────────────────────────────────────────────────────────────
   NotificationBell Stories — separate story file would be cleaner, but
   keeping them together for now for easier discovery
   ───────────────────────────────────────────────────────────────────────────── */

export const BellNoNotifications: StoryObj<typeof NotificationBell> = {
  name: "Bell: No Notifications",
  render: () => <NotificationBell unreadCount={0} disabled={false} />,
};

export const BellWithBadge: StoryObj<typeof NotificationBell> = {
  name: "Bell: With Badge",
  render: () => <NotificationBell unreadCount={3} disabled={false} />,
};

export const BellManyNotifications: StoryObj<typeof NotificationBell> = {
  name: "Bell: 9+ Badge",
  render: () => <NotificationBell unreadCount={42} disabled={false} />,
};

export const BellDisabled: StoryObj<typeof NotificationBell> = {
  name: "Bell: Disabled (Default)",
  render: () => <NotificationBell unreadCount={5} disabled={true} />,
};

/* ─────────────────────────────────────────────────────────────────────────────
   SettingsButton Stories
   ───────────────────────────────────────────────────────────────────────────── */

export const Settings: StoryObj<typeof SettingsButton> = {
  name: "Settings Button",
  render: () => <SettingsButton onClick={() => alert("Settings clicked")} />,
};

/* ─────────────────────────────────────────────────────────────────────────────
   SupportIcon Stories
   ───────────────────────────────────────────────────────────────────────────── */

export const SupportIconDefault: StoryObj<typeof SupportIcon> = {
  name: "Support Icon",
  render: () => (
    <div className="flex items-center gap-2 text-text-secondary">
      <SupportIcon />
      <span className="text-sm">Support</span>
    </div>
  ),
};

export const SupportIconSizes: StoryObj<typeof SupportIcon> = {
  name: "Support Icon: Sizes",
  render: () => (
    <div className="flex items-center gap-4 text-text-secondary">
      <SupportIcon size={12} />
      <SupportIcon size={16} />
      <SupportIcon size={20} />
      <SupportIcon size={24} />
    </div>
  ),
};

/* ─────────────────────────────────────────────────────────────────────────────
   All Actions Together
   ───────────────────────────────────────────────────────────────────────────── */

export const AllActions: StoryObj = {
  name: "All Header Actions",
  render: () => {
    const [mode, setMode] = useState<"light" | "dark">("light");
    return (
      <div className="flex items-center gap-1 rounded-lg bg-bg-primary p-2">
        {/* Support link */}
        <a
          href="#"
          className={cx(
            "flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-text-secondary",
            "transition-colors hover:bg-bg-secondary hover:text-text-primary",
          )}
        >
          <SupportIcon size={16} />
          <span>Support</span>
        </a>

        {/* Settings */}
        <SettingsButton />

        {/* Theme toggle */}
        <ThemeToggleButton
          mode={mode}
          onToggle={() => setMode((m) => (m === "light" ? "dark" : "light"))}
        />

        {/* Notifications */}
        <NotificationBell unreadCount={2} disabled={false} />
      </div>
    );
  },
};
