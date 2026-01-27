import { EllipseLoader, IconButton } from '@reinvention-ai/canvas-core';
import React from 'react';
import { MdClose, MdAdd, MdMic, MdSend } from 'react-icons/md';

import type { ChatTab } from '../hooks/useChatTabs';
import type { ChatMessage } from '../hooks/useSession';

interface ChatPanelProps {
  tabs: ChatTab[];
  activeTab: ChatTab | null;
  messages: ChatMessage[];
  isLoading?: boolean;
  onCloseTab?: (tabId: string) => void;
  onNewTab?: () => void;
  onSetActiveTab?: (tabId: string) => void;
}

/**
 * Chat Panel Component
 *
 * Right panel with:
 * - Multi-tab support
 * - Session messages
 * - Disabled input during loading
 */
const ChatPanel: React.FC<ChatPanelProps> = ({
  tabs,
  activeTab: _activeTab,
  messages,
  isLoading = false,
  onCloseTab,
  onNewTab,
  onSetActiveTab,
}) => {
  const handleTabClick = (e: React.MouseEvent<HTMLButtonElement>, tabId: string) => {
    e.preventDefault();
    e.stopPropagation();
    onSetActiveTab?.(tabId);
  };

  return (
    <aside className="app-chat">
      {/* Tab header */}
      <div className="app-chat__tab">
        {tabs.length > 0 ? (
          <>
            <div className="app-chat__tabs-list">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  className={`app-chat__tab-item ${tab.isActive ? 'app-chat__tab-item--active' : ''}`}
                  onClick={(e) => handleTabClick(e, tab.id)}
                  aria-label={tab.label}
                >
                  <span className="app-chat__tab-label">{tab.label}</span>
                  <IconButton
                    icon={MdClose}
                    aria-label="Close tab"
                    size="xs"
                    variant="minimal"
                    shape="rounded"
                    className="app-chat__tab-close"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onCloseTab?.(tab.id);
                    }}
                  />
                </button>
              ))}
            </div>
            <IconButton
              icon={MdAdd}
              aria-label="New tab"
              size="sm"
              variant="default"
              shape="rounded"
              className="app-chat__tab-icon"
              onClick={onNewTab}
            />
          </>
        ) : (
          <>
            <span className="app-chat__tab-label">Identify...</span>
            <div className="app-chat__tab-actions">
              <IconButton
                icon={MdAdd}
                aria-label="New tab"
                size="sm"
                variant="default"
                shape="rounded"
                className="app-chat__tab-icon"
                onClick={onNewTab}
              />
            </div>
          </>
        )}
      </div>

      {/* Chat header card */}
      <div className="app-chat__header-card">
        <h2 className="app-chat__title">Reinvent Strategy</h2>
        <p className="app-chat__subtitle">
          Identify the next best move for every client and account
        </p>
      </div>

      {/* Message area */}
      <div className="app-chat__messages">
        {isLoading ? (
          <div className="app-chat__messages-loading">
            <EllipseLoader size={102} speed={2} />
          </div>
        ) : messages.length > 0 ? (
          messages.map((message) => (
            <div
              key={message.id}
              className={`app-chat__message app-chat__message--${message.role}`}
            >
              <p className="app-chat__message-text">{message.content}</p>
            </div>
          ))
        ) : (
          <div className="app-chat__message app-chat__message--assistant">
            <p className="app-chat__message-text">
              I see you're currently working with the Citibank account. Would you like help
              identifying the next best strategic move for this client?
            </p>
          </div>
        )}
      </div>

      {/* CTA options with checkboxes */}
      <div className="app-chat__options">
        <label className="app-chat__option app-chat__option--selected">
          <input
            type="radio"
            name="strategy-option"
            defaultChecked
            className="app-chat__checkbox"
          />
          <span className="app-chat__option-text">Yes, let's do it</span>
        </label>
        <label className="app-chat__option">
          <input type="radio" name="strategy-option" className="app-chat__checkbox" />
          <span className="app-chat__option-text">I want to work on a different client</span>
        </label>
      </div>

      {/* Input area */}
      <div className="app-chat__input-wrapper">
        <input
          type="text"
          className="app-chat__input"
          placeholder="Type here"
          disabled={isLoading}
        />
        <div className="app-chat__input-actions">
          <IconButton
            icon={MdMic}
            aria-label="Voice input"
            size="sm"
            variant="minimal"
            shape="rounded"
            className="app-chat__input-icon"
            disabled={isLoading}
          />
          <IconButton
            icon={MdSend}
            aria-label="Send"
            size="sm"
            variant="minimal"
            shape="rounded"
            className="app-chat__input-icon"
            disabled={isLoading}
          />
        </div>
      </div>
    </aside>
  );
};

export default ChatPanel;
