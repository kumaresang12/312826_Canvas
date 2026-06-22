import React from 'react';
import { MdAdd, MdClose } from 'react-icons/md';

import AppTooltip from '../AppTooltip';
import type { DocTab } from './types';

export interface CanvasDocTabBarProps {
  docTabs: DocTab[];
  activeDocTabId: string;
  getConversationTitle: (chatSessionId: string) => string | null | undefined;
  onSelectDocTab: (tabId: string) => void;
  onCloseDocTab: (e: React.MouseEvent, tabId: string) => void;
  onNewDocTab: () => void;
  onRequestNewChatTabStart?: () => void;
}

export const CanvasDocTabBar: React.FC<CanvasDocTabBarProps> = ({
  docTabs,
  activeDocTabId,
  getConversationTitle,
  onSelectDocTab,
  onCloseDocTab,
  onNewDocTab,
  onRequestNewChatTabStart,
}) => (
  <div className="app-canvas__topbar">
    <div className="app-canvas__topbar-left">
      <div className="app-canvas__tab-bar">
        <div
          className="app-canvas__doc-tabs"
          role="tablist"
          aria-label="Document tabs"
        >
          {docTabs.map((tab) => {
            const tabConversationTitle = tab.chatSessionId
              ? getConversationTitle(tab.chatSessionId)
              : null;
            const conversationTitle =
              tabConversationTitle != null && tabConversationTitle !== ''
                ? tabConversationTitle
                : null;
            const tabDisplayTitle =
              tab.microFrontendId === 'ams-dashboard' ||
              tab.isDashboard === true ||
              tab.isUserDashboard === true ||
              tab.microFrontendId != null
                ? tab.title
                : (conversationTitle ?? tab.title);

            return (
              <div
                key={tab.id}
                role="tab"
                aria-selected={activeDocTabId === tab.id}
                aria-label={`Document: ${tabDisplayTitle}`}
                tabIndex={0}
                className={`app-canvas__doc-tab app-canvas__doc-tab--selectable ${activeDocTabId === tab.id ? 'app-canvas__doc-tab--active' : ''}`}
                onClick={() => onSelectDocTab(tab.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectDocTab(tab.id);
                  }
                }}
              >
                <span className="app-canvas__doc-tab-title">{tabDisplayTitle}</span>
                <span
                  className="app-canvas__doc-tab-hover-tooltip app-uniform-tooltip app-uniform-tooltip--nowrap"
                  aria-hidden
                >
                  {tabDisplayTitle}
                </span>
                <button
                  type="button"
                  className="app-canvas__doc-tab-close"
                  aria-label={`Close ${tabDisplayTitle}`}
                  onClick={(e) => onCloseDocTab(e, tab.id)}
                  onMouseDown={(e) => e.stopPropagation()}
                >
                  <MdClose aria-hidden />
                </button>
              </div>
            );
          })}
        </div>
        <AppTooltip content="New tab">
          <button
            type="button"
            className="app-canvas__doc-tab-new"
            aria-label="New tab"
            onPointerDown={() => onRequestNewChatTabStart?.()}
            onClick={onNewDocTab}
          >
            <MdAdd aria-hidden />
          </button>
        </AppTooltip>
      </div>
    </div>
  </div>
);
