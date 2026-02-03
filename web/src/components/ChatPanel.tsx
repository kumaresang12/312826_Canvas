import { EllipseLoader, IconButton } from '@reinvention-ai/canvas-core';
import React, { useEffect, useRef, useState } from 'react';
import { MdAdd, MdClose, MdMic, MdSend } from 'react-icons/md';

import type { ChatTab } from '../hooks/useChatTabs';
import type { ChatMessage } from '../hooks/useSession';
import { parseMessageContent, renderFormattedContent } from '../utils/messageFormatter';

interface ChatPanelProps {
  tabs: ChatTab[];
  activeTab: ChatTab | null;
  messages: ChatMessage[];
  isLoading?: boolean;
  isStreaming?: boolean;
  onCloseTab?: (tabId: string) => void;
  onNewTab?: () => void;
  onSetActiveTab?: (tabId: string) => void;
  onSendMessage?: (content: string) => Promise<void>;
}

/**
 * Chat Panel Component
 *
 * Right panel with:
 * - Multi-tab support
 * - Session messages with streaming support
 * - Auto-scroll behavior
 * - Typing indicator
 * - Formatted message rendering (headings, lists, phases)
 * - Disabled input during loading
 */
const ChatPanel: React.FC<ChatPanelProps> = ({
  tabs,
  activeTab: _activeTab,
  messages,
  isLoading = false,
  isStreaming: isStreamingProp = false,
  onCloseTab,
  onNewTab,
  onSetActiveTab,
  onSendMessage,
}) => {
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const [_isUserScrolling, setIsUserScrolling] = useState(false);
  const [shouldAutoScroll, setShouldAutoScroll] = useState(true);
  const scrollTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastScrollTopRef = useRef(0);
  const [inputValue, setInputValue] = useState('');

  // Check if there's a streaming message (from prop or message state)
  const isStreaming =
    isStreamingProp || messages.some((msg) => msg.isStreaming && msg.role === 'assistant');

  // Auto-scroll logic
  useEffect(() => {
    if (!messagesContainerRef.current || !messagesEndRef.current) {
      return;
    }

    const container = messagesContainerRef.current;
    const scrollHeight = container.scrollHeight;
    const scrollTop = container.scrollTop;
    const clientHeight = container.clientHeight;
    const isNearBottom = scrollHeight - scrollTop - clientHeight < 100; // 100px threshold

    // Auto-scroll if user is near bottom or shouldAutoScroll is true
    if (shouldAutoScroll || isNearBottom) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' });
      setShouldAutoScroll(true);
    }
  }, [messages, shouldAutoScroll, isStreaming]);

  // Handle scroll events to detect user scrolling
  const handleScroll = () => {
    if (!messagesContainerRef.current) {
      return;
    }

    const container = messagesContainerRef.current;
    const scrollTop = container.scrollTop;
    const scrollHeight = container.scrollHeight;
    const clientHeight = container.clientHeight;
    const isAtBottom = scrollHeight - scrollTop - clientHeight < 50;

    // Clear existing timeout
    if (scrollTimeoutRef.current) {
      clearTimeout(scrollTimeoutRef.current);
    }

    // If user scrolled up, pause auto-scroll
    if (scrollTop < lastScrollTopRef.current && !isAtBottom) {
      setIsUserScrolling(true);
      setShouldAutoScroll(false);
    } else if (isAtBottom) {
      // User scrolled back to bottom - resume auto-scroll
      setIsUserScrolling(false);
      setShouldAutoScroll(true);
    }

    lastScrollTopRef.current = scrollTop;

    // Reset user scrolling flag after a delay
    scrollTimeoutRef.current = setTimeout(() => {
      setIsUserScrolling(false);
    }, 150);
  };

  // Cleanup scroll timeout
  useEffect(() => {
    return () => {
      if (scrollTimeoutRef.current) {
        clearTimeout(scrollTimeoutRef.current);
      }
    };
  }, []);

  const handleTabClick = (e: React.MouseEvent<HTMLButtonElement>, tabId: string) => {
    e.preventDefault();
    e.stopPropagation();
    onSetActiveTab?.(tabId);
  };

  const handleSendMessage = async () => {
    const trimmedValue = inputValue.trim();
    if (!trimmedValue || isLoading || isStreaming || !onSendMessage) {
      return;
    }

    setInputValue('');
    try {
      await onSendMessage(trimmedValue);
    } catch (error) {
      console.error('Failed to send message:', error);
      // Restore input value on error
      setInputValue(trimmedValue);
    }
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  // Render a single message with formatting support
  const renderMessage = (message: ChatMessage) => {
    if (message.role === 'user') {
      return (
        <div key={message.id} className={`app-chat__message app-chat__message--${message.role}`}>
          <p className="app-chat__message-text">{message.content}</p>
        </div>
      );
    }

    // Assistant messages - apply formatting
    const formattedParts = parseMessageContent(message.content);
    const renderedContent = renderFormattedContent(formattedParts);

    return (
      <div
        key={message.id}
        className={`app-chat__message app-chat__message--${message.role} ${
          message.isStreaming ? 'app-chat__message--streaming' : ''
        }`}
      >
        <div className="app-chat__message-content">{renderedContent}</div>
        {message.isStreaming && (
          <span className="app-chat__message-cursor" aria-hidden="true">
            ▊
          </span>
        )}
      </div>
    );
  };

  return (
    <aside className="app-chat">
      {/* Tab header */}
      <div className="app-chat__tab">
        {tabs.length > 0 ? (
          <>
            <div className="app-chat__tabs-list">
              {tabs.map((tab) => (
                <div
                  key={tab.id}
                  className={`app-chat__tab-item ${tab.isActive ? 'app-chat__tab-item--active' : ''}`}
                >
                  <button
                    type="button"
                    className="app-chat__tab-button"
                    onClick={(e) => handleTabClick(e, tab.id)}
                    aria-label={tab.label}
                  >
                    <span className="app-chat__tab-label">{tab.label}</span>
                  </button>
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
                </div>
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
      <div className="app-chat__messages" ref={messagesContainerRef} onScroll={handleScroll}>
        {isLoading && messages.length === 0 ? (
          <div className="app-chat__messages-loading">
            <EllipseLoader size={102} speed={2} />
          </div>
        ) : messages.length > 0 ? (
          <>
            {messages.map(renderMessage)}
            {/* Typing indicator - shown when streaming */}
            {isStreaming && (
              <div
                className="app-chat__typing-indicator"
                aria-live="polite"
                aria-label="Assistant is typing"
              >
                <span className="app-chat__typing-dot" />
                <span className="app-chat__typing-dot" />
                <span className="app-chat__typing-dot" />
              </div>
            )}
            {/* Scroll anchor for auto-scroll */}
            <div ref={messagesEndRef} />
          </>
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
            disabled={isStreaming}
          />
          <span className="app-chat__option-text">Yes, let's do it</span>
        </label>
        <label className="app-chat__option">
          <input
            type="radio"
            name="strategy-option"
            className="app-chat__checkbox"
            disabled={isStreaming}
          />
          <span className="app-chat__option-text">I want to work on a different client</span>
        </label>
      </div>

      {/* Input area */}
      <div className="app-chat__input-wrapper">
        <input
          type="text"
          className="app-chat__input"
          placeholder="Type here"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          onKeyDown={handleInputKeyDown}
          disabled={isLoading || isStreaming}
        />
        <div className="app-chat__input-actions">
          <IconButton
            icon={MdMic}
            aria-label="Voice input"
            size="sm"
            variant="minimal"
            shape="rounded"
            className="app-chat__input-icon"
            disabled={isLoading || isStreaming}
          />
          <IconButton
            icon={MdSend}
            aria-label="Send"
            size="sm"
            variant="minimal"
            shape="rounded"
            className="app-chat__input-icon"
            onClick={handleSendMessage}
            disabled={isLoading || isStreaming || !inputValue.trim()}
          />
        </div>
      </div>
    </aside>
  );
};

export default ChatPanel;
