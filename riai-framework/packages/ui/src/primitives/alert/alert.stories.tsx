import React from "react";
import type { Meta, StoryObj } from "@storybook/react";
import { Alert } from "./alert";

const meta: Meta<typeof Alert> = {
  title: "Feedback/Alert",
  component: Alert,
  parameters: { layout: "centered" },
  tags: ["autodocs"],
  decorators: [
    (Story) => (
      <div style={{ width: "480px" }}>
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof Alert>;

export const Default: Story = {
  args: {
    variant: "info",
    title: "New update available",
    children: "A new version of the RIAI Canvas is available. Refresh to get the latest features.",
  },
};

export const AllVariants: Story = {
  render: () => (
    <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
      <Alert variant="info" title="Information">
        This is an informational message to let you know what is happening.
      </Alert>
      <Alert variant="success" title="Successfully saved">
        Your changes have been saved and are now live.
      </Alert>
      <Alert variant="warning" title="Attention required">
        Please review your settings before continuing with this action.
      </Alert>
      <Alert variant="error" title="An error occurred">
        Something went wrong. Please try again or contact support.
      </Alert>
    </div>
  ),
};

export const TitleOnly: Story = {
  args: {
    variant: "success",
    title: "Your profile has been updated.",
  },
};

export const Dismissible: Story = {
  render: () => {
    const [visible, setVisible] = React.useState(true);
    return visible ? (
      <Alert
        variant="error"
        title="Connection lost"
        onDismiss={() => setVisible(false)}
      >
        Unable to reach the server. Check your network connection and try again.
      </Alert>
    ) : (
      <p
        style={{
          color: "var(--color-text-secondary)",
          fontFamily: "var(--font-family-primary)",
          fontSize: "var(--text-sm, 0.875rem)",
        }}
      >
        Alert dismissed.
      </p>
    );
  },
};
