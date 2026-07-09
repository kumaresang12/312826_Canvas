import React from "react";
import type { Meta, StoryObj } from "@storybook/react";
import { PromptCard } from "./PromptCard";

const meta: Meta<typeof PromptCard> = {
  title: "Primitives/Prompt Card",
  component: PromptCard,
  parameters: { layout: "centered" },
  tags: ["autodocs"],
};

export default meta;
type Story = StoryObj<typeof PromptCard>;

/** Default — matches Figma node 17639:100600 exactly */
export const Default: Story = {
  args: {
    textContent: "Identify the next best move for your client and account",
  },
};

export const Clickable: Story = {
  args: {
    textContent: "Identify the next best move for your client and account",
    onClick: () => alert("Prompt selected"),
  },
};

export const SalesPrompt: Story = {
  args: {
    textContent: "Identifies stalled accounts and recommends growth plays for your key accounts",
  },
};

export const CampaignPrompt: Story = {
  args: {
    textContent: "Summarises campaign performance and suggests next best actions",
  },
};

/** Grid — shows multiple cards as they'd appear in a prompt picker */
export const Grid: Story = {
  render: () => (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 324px)", gap: "16px" }}>
      <PromptCard
        textContent="Identify the next best move for your client and account"
        onClick={() => {}}
      />
      <PromptCard
        textContent="Identifies stalled accounts and recommends growth plays for your key accounts"
        onClick={() => {}}
      />
      <PromptCard
        textContent="Summarises campaign performance and suggests next best actions"
        onClick={() => {}}
      />
      <PromptCard
        textContent="Synthesises research findings into actionable briefs"
        onClick={() => {}}
      />
    </div>
  ),
};
