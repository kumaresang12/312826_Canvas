import type { Meta, StoryObj } from "@storybook/react";
import { MetricsSimple, MetricsIcon03, MetricsChart01 } from "./metrics";
import { PromptCard } from "../../primitives/PromptCard";

const meta = {
  title: "Application/Metric Card",
  component: MetricsSimple,
  parameters: {
    layout: "padded",
  },
  tags: ["autodocs"],
} satisfies Meta<typeof MetricsSimple>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Simple: Story = {
  args: {
    title: "2,420",
    subtitle: "Total Views",
    type: "simple",
    trend: "positive",
    change: "12%",
  },
};

export const SimpleNegativeTrend: Story = {
  args: {
    title: "1,842",
    subtitle: "Bounce Rate",
    type: "trend",
    trend: "negative",
    change: "-8%",
  },
};

export const WithIcon: Story = {
  render: () => (
    <MetricsIcon03
      title="3,251"
      subtitle="Active Users"
      change="24%"
      changeTrend="positive"
    />
  ),
};

export const WithChart: Story = {
  render: () => (
    <MetricsChart01
      title="$45,231"
      subtitle="Revenue (30 days)"
      change="18%"
      changeDescription="vs last month"
      trend="positive"
    />
  ),
};

export const Grid: Story = {
  render: () => (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      <MetricsSimple
        title="2,420"
        subtitle="Total Views"
        type="simple"
        trend="positive"
        change="12%"
      />
      <MetricsSimple
        title="1,842"
        subtitle="Conversions"
        type="trend"
        trend="positive"
        change="24%"
      />
      <MetricsIcon03
        title="3,251"
        subtitle="Active Users"
        change="8%"
        changeTrend="positive"
      />
      <MetricsChart01
        title="$45,231"
        subtitle="Revenue"
        change="18%"
        trend="positive"
      />
      <MetricsChart01
        title="1,234"
        subtitle="Signups"
        change="-5%"
        trend="negative"
      />
      <MetricsSimple
        title="98.2%"
        subtitle="Uptime"
        type="modern"
        trend="positive"
        change="100%"
      />
      <PromptCard
        showHeader
        headerLabel="CALs / Sales"
        titlePrefix="Identifies stalled accounts and "
        titleEmphasis="recommends growth plays"
      />
    </div>
  ),
};

export const PromptCardMenu: Story = {
  name: "Prompt Card",
  render: () => (
    <PromptCard
      showHeader
      headerLabel=""
      titlePrefix="Summarizes campaign performance and "
      titleEmphasis="suggests next best actions"
    />
  ),
};
