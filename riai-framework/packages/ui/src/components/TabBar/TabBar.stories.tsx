import React, { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { TabBar, type TabBarTab } from './TabBar';
import './styles.css';

const noop = () => {};

const meta: Meta<typeof TabBar> = {
  title: 'Shell/TabBar',
  component: TabBar,
  parameters: {
    layout: 'fullscreen',
  },
  decorators: [
    (Story) => (
      <div
        style={{
          width: 600,
          background: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: 10,
          margin: 32,
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <Story />
        {/* Content area below tabs — shows the active tab's seamless connection */}
        <div style={{ flex: 1, padding: '16px', minHeight: 60, background: '#ffffff' }} />
      </div>
    ),
  ],
  args: {
    onActivate: noop,
    onClose: noop,
  },
};

export default meta;
type Story = StoryObj<typeof TabBar>;

export const Default: Story = {
  args: {
    tabs: [
      { id: 'tab-1', label: 'Home', icon: '🏠', closable: true },
      { id: 'tab-2', label: 'Dashboard', icon: '📊', closable: true },
      { id: 'tab-3', label: 'Projects', closable: true },
    ],
    activeTabId: 'tab-2',
  },
};

export const SingleTab: Story = {
  args: {
    tabs: [{ id: 'tab-1', label: 'Home', closable: false }],
    activeTabId: 'tab-1',
  },
};

export const ManyTabs: Story = {
  args: {
    tabs: Array.from({ length: 8 }, (_, i) => ({
      id: `tab-${i + 1}`,
      label: `Tab ${i + 1} — Long Label`,
      closable: true,
    })),
    activeTabId: 'tab-3',
  },
};

export const WithNewButton: Story = {
  args: {
    tabs: [
      { id: 'tab-1', label: 'Home', closable: true },
      { id: 'tab-2', label: 'Dashboard', closable: true },
    ],
    activeTabId: 'tab-1',
    onNew: noop,
  },
};

export const EmptyWithNew: Story = {
  args: {
    tabs: [],
    activeTabId: null,
    onNew: noop,
  },
};

// ── Interactive story — fully controlled with local state ─────────────────────
// Shows open/activate/close behaviour without needing useTabManager (which lives
// in @riai/canvas-shell and can't be imported here).
const INITIAL_TABS: TabBarTab[] = [
  { id: 'home', label: 'Home', closable: false },
  { id: 'dashboard', label: 'Dashboard', closable: true },
  { id: 'marketplace', label: 'Marketplace', closable: true },
];

let nextId = 1;

export const Interactive: Story = {
  render: () => {
    const [tabs, setTabs] = useState<TabBarTab[]>(INITIAL_TABS);
    const [activeTabId, setActiveTabId] = useState<string>('dashboard');

    const handleActivate = (id: string) => setActiveTabId(id);

    const handleClose = (id: string) => {
      setTabs((prev) => {
        const next = prev.filter((t) => t.id !== id);
        if (activeTabId === id && next.length > 0) {
          const idx = prev.findIndex((t) => t.id === id);
          setActiveTabId((next[idx] ?? next[idx - 1])?.id ?? '');
        }
        return next;
      });
    };

    const handleNew = () => {
      const id = `new-${nextId++}`;
      const newTab: TabBarTab = { id, label: `New tab ${nextId - 1}`, closable: true };
      setTabs((prev) => [...prev, newTab]);
      setActiveTabId(id);
    };

    return (
      <div style={{ padding: 16 }}>
        <p style={{ marginBottom: 12, fontSize: 13, color: '#666' }}>
          Click tabs to activate · × to close · + to open a new one
        </p>
        <TabBar
          tabs={tabs}
          activeTabId={activeTabId}
          onActivate={handleActivate}
          onClose={handleClose}
          onNew={handleNew}
        />
        <div style={{ padding: '16px 8px', fontSize: 13, color: '#444' }}>
          Active: <strong>{tabs.find((t) => t.id === activeTabId)?.label ?? '—'}</strong>
          {' · '}Open tabs: {tabs.map((t) => t.label).join(', ')}
        </div>
      </div>
    );
  },
};
