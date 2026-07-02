import React from "react";
import type { Meta, StoryObj } from "@storybook/react";
import { SearchLg } from "@untitledui/icons";
import { TextField } from "./text-field";

const meta: Meta<typeof TextField> = {
  title: "Inputs/Text Field",
  component: TextField,
  parameters: { layout: "centered" },
  tags: ["autodocs"],
  decorators: [
    (Story) => (
      <div style={{ width: "320px" }}>
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof TextField>;

export const Default: Story = {
  args: {
    label: "Email",
    placeholder: "Enter your email",
    size: "md",
  },
};

export const WithHint: Story = {
  args: {
    label: "Username",
    placeholder: "e.g. billy.criddle",
    hint: "Choose a unique username. You can change this later.",
  },
};

export const WithError: Story = {
  args: {
    label: "Email",
    placeholder: "Enter your email",
    isInvalid: true,
    errorMessage: "Please enter a valid email address.",
  },
};

export const WithLeadingIcon: Story = {
  args: {
    label: "Search",
    placeholder: "Search for anything…",
    leadingIcon: SearchLg as React.FC<{ className?: string }>,
  },
};

export const Disabled: Story = {
  args: {
    label: "Email",
    placeholder: "Enter your email",
    isDisabled: true,
    value: "billy.j.criddle@accenture.com",
  },
};

export const Sizes: Story = {
  render: () => (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      <TextField
        label="Small (sm)"
        placeholder="Height 36px"
        size="sm"
      />
      <TextField
        label="Medium (md — default)"
        placeholder="Height 40px"
        size="md"
      />
    </div>
  ),
};
