import React, { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { NotificationPanel } from './NotificationPanel';
import { NotificationItem } from './NotificationItem';
import { NotificationEmptyState } from './NotificationEmptyState';
import { NotificationBell } from '../shell-frame/NotificationBell';
import type { NotificationItemData } from './NotificationItem';

const meta: Meta<typeof NotificationPanel> = {
  title: 'Shell Frame/NotificationPanel',
  component: NotificationPanel,
  parameters: { layout: 'fullscreen' },
};

export default meta;
type Story = StoryObj<typeof NotificationPanel>;

// ── Fixtures ──────────────────────────────────────────────────────────────────

const now = Date.now();

const NOTIFICATIONS: NotificationItemData[] = [
  {
    id: '1',
    title: 'Task assigned to you',
    description: 'You have been assigned "Review strategy document" in the Accenture Strategy project.',
    createdAt: new Date(now - 10 * 60_000).toISOString(),
    status: 'unread',
  },
  {
    id: '2',
    title: 'Step waiting for input',
    description: 'Step 3 "Stakeholder Analysis" is waiting for your input before it can continue.',
    createdAt: new Date(now - 45 * 60_000).toISOString(),
    status: 'unread',
  },
  {
    id: '3',
    title: 'Project completed',
    description: 'The "Q4 Planning" project has been completed successfully.',
    createdAt: new Date(now - 2 * 3600_000).toISOString(),
    status: 'read',
  },
  {
    id: '4',
    title: 'You were mentioned',
    description: 'Ali Raza mentioned you in a comment on the "Market Analysis" journey.',
    createdAt: new Date(now - 5 * 3600_000).toISOString(),
    status: 'read',
  },
  {
    id: '5',
    title: 'Export ready to download',
    description: 'Your document export "Strategy_Report_v2.pdf" is ready.',
    createdAt: new Date(now - 24 * 3600_000).toISOString(),
    status: 'unread',
  },
];

// ── Helper components ─────────────────────────────────────────────────────────

function ActionMenu() {
  return (
    <button
      type="button"
      title="More actions"
      style={{
        background: 'none',
        border: 'none',
        cursor: 'pointer',
        color: 'var(--color-text-tertiary)',
        fontSize: 18,
        padding: '0 4px',
        lineHeight: 1,
      }}
    >
      ⋯
    </button>
  );
}

function PanelHeader({ unreadCount, onMarkAllRead }: { unreadCount: number; onMarkAllRead: () => void }) {
  return (
    <>
      <span style={{ fontWeight: 600, fontSize: 14 }}>Notifications</span>
      {unreadCount > 0 && (
        <button
          type="button"
          onClick={onMarkAllRead}
          style={{
            marginLeft: 'auto',
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            fontSize: 12,
            color: 'var(--color-accent-teal, var(--color-primary))',
          }}
        >
          Mark all read
        </button>
      )}
    </>
  );
}

// ── Stories ───────────────────────────────────────────────────────────────────

/** Compact dropdown panel — the default view when the bell is clicked. */
export const Compact: Story = {
  render: () => {
    const [items, setItems] = useState(NOTIFICATIONS);
    const unread = items.filter(n => n.status === 'unread').length;

    return (
      <div style={{ padding: 24, display: 'flex', justifyContent: 'flex-end', background: 'var(--color-bg-default, #f5f5f5)', minHeight: '100vh' }}>
        <NotificationPanel
          mode="compact"
          renderHeader={() => (
            <PanelHeader
              unreadCount={unread}
              onMarkAllRead={() => setItems(items.map(n => ({ ...n, status: 'read' as const })))}
            />
          )}
          renderList={() => items.length === 0
            ? <NotificationEmptyState />
            : items.map(n => (
              <NotificationItem
                key={n.id}
                notification={n}
                onClick={() => setItems(prev => prev.map(i => i.id === n.id ? { ...i, status: 'read' as const } : i))}
                renderActions={() => <ActionMenu />}
              />
            ))
          }
        />
      </div>
    );
  },
};

/** Empty state — no notifications yet. */
export const Empty: Story = {
  render: () => (
    <div style={{ padding: 24, display: 'flex', justifyContent: 'flex-end', background: 'var(--color-bg-default, #f5f5f5)', minHeight: '100vh' }}>
      <NotificationPanel
        mode="compact"
        renderHeader={() => <span style={{ fontWeight: 600, fontSize: 14 }}>Notifications</span>}
        renderList={() => <NotificationEmptyState />}
      />
    </div>
  ),
};

/** Expanded two-column view — triggered from the compact panel's expand button. */
export const Expanded: Story = {
  render: () => {
    const [items, setItems] = useState(NOTIFICATIONS);
    const [selected, setSelected] = useState<NotificationItemData | null>(items[0]);
    const unread = items.filter(n => n.status === 'unread').length;

    return (
      <div style={{ padding: 24, background: 'var(--color-bg-default, #f5f5f5)', height: '100vh', boxSizing: 'border-box' }}>
        <NotificationPanel
          mode="expanded"
          renderHeader={() => (
            <PanelHeader
              unreadCount={unread}
              onMarkAllRead={() => setItems(items.map(n => ({ ...n, status: 'read' as const })))}
            />
          )}
          renderList={() => items.map(n => (
            <NotificationItem
              key={n.id}
              notification={n}
              isSelected={selected?.id === n.id}
              onClick={() => {
                setSelected(n);
                setItems(prev => prev.map(i => i.id === n.id ? { ...i, status: 'read' as const } : i));
              }}
              renderActions={() => <ActionMenu />}
            />
          ))}
          renderDetail={() => selected ? (
            <div style={{ padding: 24 }}>
              <h3 style={{ margin: '0 0 8px', fontSize: 15, fontWeight: 600 }}>{selected.title}</h3>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--color-text-secondary)', lineHeight: 1.5 }}>
                {selected.description ?? 'No additional details.'}
              </p>
            </div>
          ) : (
            <div style={{ padding: 24, color: 'var(--color-text-tertiary)', fontSize: 13 }}>
              Select a notification to view details.
            </div>
          )}
        />
      </div>
    );
  },
};

/**
 * Bell + panel — shows the bell badge in a mock header bar and toggles the compact
 * panel open/closed on click. This is the closest to the real shell integration.
 */
export const BellWithPanel: Story = {
  render: () => {
    const [open, setOpen] = useState(false);
    const [items, setItems] = useState(NOTIFICATIONS);
    const unread = items.filter(n => n.status === 'unread').length;

    return (
      <div style={{ background: 'var(--color-bg-default, #f5f5f5)', minHeight: '100vh' }}>
        {/* Mock header bar */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 24px',
          height: 56,
          background: 'var(--color-bg-white, white)',
          borderBottom: '1px solid var(--color-border-default, #e5e7eb)',
          position: 'relative',
        }}>
          <strong style={{ fontSize: 14 }}>Reinvention AI</strong>
          <NotificationBell unreadCount={unread} onClick={() => setOpen(o => !o)} />
        </div>

        {/* Panel positioned below header, pinned to the right */}
        {open && (
          <div style={{ display: 'flex', justifyContent: 'flex-end', padding: '8px 24px 0' }}>
            <NotificationPanel
              mode="compact"
              onClose={() => setOpen(false)}
              renderHeader={() => (
                <PanelHeader
                  unreadCount={unread}
                  onMarkAllRead={() => setItems(items.map(n => ({ ...n, status: 'read' as const })))}
                />
              )}
              renderList={() => items.length === 0
                ? <NotificationEmptyState />
                : items.map(n => (
                  <NotificationItem
                    key={n.id}
                    notification={n}
                    onClick={() => {
                      setItems(prev => prev.map(i => i.id === n.id ? { ...i, status: 'read' as const } : i));
                    }}
                    renderActions={() => <ActionMenu />}
                  />
                ))
              }
            />
          </div>
        )}
      </div>
    );
  },
};
