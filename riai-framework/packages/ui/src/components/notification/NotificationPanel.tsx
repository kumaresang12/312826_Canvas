import React from 'react';

export type NotificationPanelMode = 'compact' | 'expanded';

export interface NotificationPanelProps {
  mode: NotificationPanelMode;
  /** Slot: panel header bar (title, "mark all read" button, close button). */
  renderHeader?: () => React.ReactNode;
  /** Slot: scrollable notification list. */
  renderList?: () => React.ReactNode;
  /** Slot: right-column detail pane (expanded mode only). */
  renderDetail?: () => React.ReactNode;
  /** Slot: filter/sort controls above the list. */
  renderFilters?: () => React.ReactNode;
  onClose?: () => void;
  className?: string;
}

const COMPACT_WIDTH = 400;
const EXPANDED_LIST_WIDTH = 360;

/**
 * Dumb layout frame for the notification panel. No data, no store, no portal.
 *
 * Compact mode: a card-shaped dropdown (fixed width, scrollable list).
 * Expanded mode: a two-column layout (list left, detail right) that fills its container.
 *
 * Portaling is the responsibility of the consumer (@riai/canvas-shell RiaiNotificationPanel).
 */
export const NotificationPanel: React.FC<NotificationPanelProps> = ({
  mode,
  renderHeader,
  renderList,
  renderDetail,
  renderFilters,
  onClose,
  className,
}) => {
  const isExpanded = mode === 'expanded';

  return (
    <div
      className={['canvas-notification-panel', `canvas-notification-panel--${mode}`, className].filter(Boolean).join(' ')}
      style={{
        display: 'flex',
        flexDirection: 'column',
        background: 'var(--color-bg-notification-panel, var(--color-bg-white))',
        border: '1px solid var(--color-border-default)',
        borderRadius: isExpanded ? 'var(--radius-lg)' : 'var(--radius-md)',
        boxShadow: isExpanded ? 'none' : 'var(--shadow-lg)',
        overflow: 'hidden',
        width: isExpanded ? '100%' : `${COMPACT_WIDTH}px`,
        maxHeight: isExpanded ? '100%' : '560px',
        height: isExpanded ? '100%' : 'auto',
      }}
    >
      {/* Header */}
      {renderHeader && (
        <div
          className="canvas-notification-panel__header"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '12px 16px',
            borderBottom: '1px solid var(--color-border-default)',
            flexShrink: 0,
            gap: '8px',
          }}
        >
          {renderHeader()}
          {onClose && !isExpanded && (
            <button
              type="button"
              aria-label="Close notifications"
              onClick={onClose}
              style={{
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                color: 'var(--color-text-secondary)',
                padding: '4px',
                lineHeight: 1,
              }}
            >
              ✕
            </button>
          )}
        </div>
      )}

      {/* Filters */}
      {renderFilters && (
        <div
          className="canvas-notification-panel__filters"
          style={{
            borderBottom: '1px solid var(--color-border-default)',
            flexShrink: 0,
          }}
        >
          {renderFilters()}
        </div>
      )}

      {/* Body: list [+ detail] */}
      <div
        className="canvas-notification-panel__body"
        style={{
          display: 'flex',
          flex: 1,
          minHeight: 0,
          overflow: 'hidden',
        }}
      >
        {/* List column */}
        <div
          className="canvas-notification-panel__list"
          style={{
            width: isExpanded ? `${EXPANDED_LIST_WIDTH}px` : '100%',
            flexShrink: 0,
            overflowY: 'auto',
            borderRight: isExpanded ? '1px solid var(--color-border-default)' : 'none',
          }}
        >
          {renderList?.()}
        </div>

        {/* Detail column (expanded only) */}
        {isExpanded && renderDetail && (
          <div
            className="canvas-notification-panel__detail"
            style={{ flex: 1, minWidth: 0, overflowY: 'auto' }}
          >
            {renderDetail()}
          </div>
        )}
      </div>
    </div>
  );
};
