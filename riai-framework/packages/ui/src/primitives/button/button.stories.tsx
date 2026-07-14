import React from "react";
import type { Meta, StoryObj } from "@storybook/react";
import { Plus, ArrowRight } from "@untitledui/icons";
import { Button } from "./button";

const meta: Meta<typeof Button> = {
  title: "Actions/Button",
  component: Button,
  parameters: { layout: "centered" },
  tags: ["autodocs"],
  args: {
    children: "Button",
  },
};

export default meta;
type Story = StoryObj<typeof Button>;

export const Default: Story = {
  args: {
    variant: "primary",
    size: "md",
  },
};

export const AllVariants: Story = {
  render: () => (
    <div style={{ display: "flex", flexWrap: "wrap", gap: "16px", alignItems: "center" }}>
      {(["primary", "secondary", "tertiary", "ghost", "link", "destructive"] as const).map(
        (variant) => (
          <div
            key={variant}
            style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "8px" }}
          >
            <Button variant={variant}>{variant}</Button>
            <span
              style={{
                fontSize: "var(--text-xs, 0.75rem)",
                color: "var(--color-text-tertiary)",
                fontFamily: "var(--font-family-primary)",
              }}
            >
              {variant}
            </span>
          </div>
        ),
      )}
    </div>
  ),
};

export const Sizes: Story = {
  render: () => (
    <div style={{ display: "flex", flexWrap: "wrap", gap: "16px", alignItems: "center" }}>
      {(["sm", "md", "lg", "xl"] as const).map((size) => (
        <div
          key={size}
          style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "8px" }}
        >
          <Button variant="primary" size={size}>
            Button
          </Button>
          <span
            style={{
              fontSize: "var(--text-xs, 0.75rem)",
              color: "var(--color-text-tertiary)",
              fontFamily: "var(--font-family-primary)",
            }}
          >
            {size}
          </span>
        </div>
      ))}
    </div>
  ),
};

export const WithIcons: Story = {
  render: () => (
    <div style={{ display: "flex", gap: "16px", alignItems: "center", flexWrap: "wrap" }}>
      <Button
        variant="primary"
        leadingIcon={Plus as React.FC<{ className?: string }>}
      >
        New item
      </Button>
      <Button
        variant="secondary"
        trailingIcon={ArrowRight as React.FC<{ className?: string }>}
      >
        Continue
      </Button>
      <Button
        variant="ghost"
        leadingIcon={Plus as React.FC<{ className?: string }>}
        trailingIcon={ArrowRight as React.FC<{ className?: string }>}
      >
        Both icons
      </Button>
    </div>
  ),
};

export const States: Story = {
  render: () => (
    <div style={{ display: "flex", gap: "16px", alignItems: "center", flexWrap: "wrap" }}>
      <Button variant="primary" isDisabled>
        Disabled
      </Button>
      <Button variant="primary" isLoading>
        Loading
      </Button>
      <Button variant="secondary" isDisabled>
        Disabled secondary
      </Button>
    </div>
  ),
};

export const Destructive: Story = {
  args: {
    variant: "destructive",
    children: "Delete account",
  },
};
