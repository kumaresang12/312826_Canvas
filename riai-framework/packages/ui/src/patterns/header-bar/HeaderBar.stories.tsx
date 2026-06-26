import React from "react";
import type { Meta, StoryObj } from "@storybook/react";
import { HelpCircle, Settings01, Bell01 } from "@untitledui/icons";
import { HeaderBar } from "./HeaderBar";
import { cx } from "../../utils/cx";

const meta: Meta<typeof HeaderBar> = {
  title: "Patterns/Header Bar",
  component: HeaderBar,
  parameters: { layout: "fullscreen" },
  tags: ["autodocs"],
  argTypes: {
    showBrandStripe: {
      control: "boolean",
      description: "Show the teal→gold gradient stripe at top",
    },
  },
};

export default meta;
type Story = StoryObj<typeof HeaderBar>;

/* ─────────────────────────────────────────────────────────────────────────────
   Helper components for stories
   ───────────────────────────────────────────────────────────────────────────── */

const Logo = () => (
  <div className="flex items-center gap-2">
    <div className="flex size-8 items-center justify-center rounded-lg bg-brand-600">
      <span className="text-sm font-bold text-white">R</span>
    </div>
    <span className="text-sm font-semibold text-text-primary">
      REINVENTION.AI
    </span>
  </div>
);

const IconButton = ({
  icon: Icon,
  label,
  badge,
}: {
  icon: React.FC<{ className?: string }>;
  label: string;
  badge?: number;
}) => (
  <button
    type="button"
    aria-label={label}
    className={cx(
      "relative rounded-lg p-2 text-text-secondary transition-colors",
      "hover:bg-bg-secondary hover:text-text-primary",
      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500",
    )}
  >
    <Icon className="size-5" />
    {badge != null && badge > 0 && (
      <span className="absolute -right-0.5 -top-0.5 flex size-4 items-center justify-center rounded-full bg-red-500 text-[10px] font-medium text-white">
        {badge > 9 ? "9+" : badge}
      </span>
    )}
  </button>
);

const SupportLink = () => (
  <a
    href="#"
    className={cx(
      "flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-text-secondary",
      "transition-colors hover:bg-bg-secondary hover:text-text-primary",
    )}
  >
    <HelpCircle className="size-4" />
    <span>Support</span>
  </a>
);

/* ─────────────────────────────────────────────────────────────────────────────
   Stories
   ───────────────────────────────────────────────────────────────────────────── */

/** Minimal header with just a logo */
export const Default: Story = {
  args: {
    left: <Logo />,
  },
};

/** Header with all action icons — matches the Figma design */
export const WithActions: Story = {
  args: {
    left: <Logo />,
    right: (
      <div className="flex items-center gap-1">
        <SupportLink />
        <IconButton icon={Settings01} label="Settings" />
        <IconButton icon={Bell01} label="Notifications" badge={2} />
      </div>
    ),
  },
};

/** Header with a center slot for breadcrumbs or search */
export const WithCenter: Story = {
  args: {
    left: <Logo />,
    center: (
      <nav className="text-sm text-text-secondary">
        <span>Home</span>
        <span className="mx-2">/</span>
        <span className="text-text-primary">Projects</span>
      </nav>
    ),
    right: (
      <div className="flex items-center gap-1">
        <IconButton icon={Settings01} label="Settings" />
        <IconButton icon={Bell01} label="Notifications" />
      </div>
    ),
  },
};

/** Header without the brand gradient stripe */
export const NoBrandStripe: Story = {
  args: {
    left: <Logo />,
    right: (
      <div className="flex items-center gap-1">
        <SupportLink />
        <IconButton icon={Settings01} label="Settings" />
      </div>
    ),
    showBrandStripe: false,
  },
};

/** Empty header — useful as a baseline */
export const Empty: Story = {
  args: {},
};
