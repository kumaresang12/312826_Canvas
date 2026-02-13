import { EllipseLoader } from '@reinvention-ai/canvas-core';
import React, { useEffect, useRef, useState } from 'react';

import type { ChatMessage } from '../hooks/useSession';
import chevronDownIcon from '../icons/chevron-down.svg';
import copyIcon from '../icons/copy.svg';
import loaderIcon from '../icons/loader.svg';
import microphoneIcon from '../icons/microphone.svg';
import plusIcon from '../icons/plus.svg';
import refreshIcon from '../icons/refresh.svg';
import sendIcon from '../icons/send.svg';
import shareIcon from '../icons/share.svg';
import threeDotsMenuIcon from '../icons/three-dots-menu.svg';
import thumbsDownIcon from '../icons/thumbs-down.svg';
import thumbsUpIcon from '../icons/thumbs-up.svg';
import { LLMFormProvider } from '../llm-form-engine';
import { FormMessagePlugin } from '../llm-form-engine/FormMessagePlugin';
import { parseMessageContent, renderFormattedContent } from '../utils/messageFormatter';

import StepsRenderer from './chat/StepsRenderer';

interface ChatPanelProps {
  messages: ChatMessage[];
  isLoading?: boolean;
  isStreaming?: boolean;
  onSendMessage?: (content: string) => Promise<void>;
  onCloseChat?: () => void;
}

/**
 * Chat Panel Component
 *
 * Right panel with:
 * - Session messages with streaming support
 * - Auto-scroll behavior
 * - Typing indicator
 * - Formatted message rendering (headings, lists, phases)
 * - Disabled input during loading
 */
const ChatPanel: React.FC<ChatPanelProps> = ({
  messages,
  isLoading = false,
  isStreaming: isStreamingProp = false,
  onSendMessage,
  onCloseChat,
}) => {
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const [_isUserScrolling, setIsUserScrolling] = useState(false);
  const [shouldAutoScroll, setShouldAutoScroll] = useState(true);
  const scrollTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastScrollTopRef = useRef(0);
  const [inputValue, setInputValue] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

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

  const handleRefreshChat = () => {
    // Refresh chat logic - can be wired to reset/refresh session if needed
    // TODO: Implement refresh logic if needed
  };

  const handleCloseChat = () => {
    onCloseChat?.();
  };

  const handleFileUploadClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      // Handle file upload
      // TODO: Implement file upload logic (e.g., upload to server, attach to message, etc.)
      // You can integrate this with your API endpoint for file uploads
      // File details: name, type, size available for use
    }
    // Reset input to allow selecting the same file again
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // Auto-resize textarea
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${textareaRef.current.scrollHeight}px`;
    }
  }, [inputValue]);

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

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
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

    // Assistant messages - check for structured data first
    if (message.structuredData?.steps && message.structuredData.steps.length > 0) {
      // Render structured steps UI
      const stepsContent = (
        <div
          className={`app-chat__message app-chat__message--${message.role} ${
            message.isStreaming ? 'app-chat__message--streaming' : ''
          }`}
        >
          <StepsRenderer steps={message.structuredData.steps} />
          {message.isStreaming && (
            <span className="app-chat__message-cursor" aria-hidden="true"></span>
          )}
          {!message.isStreaming && (
            <div className="reactionBar">
              <button type="button" className="reactionBtn" aria-label="Copy">
                <img src={copyIcon} alt="" width="16" height="16" />
              </button>
              <button type="button" className="reactionBtn" aria-label="Thumbs up">
                <img src={thumbsUpIcon} alt="" width="16" height="16" />
              </button>
              <button type="button" className="reactionBtn" aria-label="Thumbs down">
                <img src={thumbsDownIcon} alt="" width="16" height="16" />
              </button>
              <button type="button" className="reactionBtn" aria-label="Share">
                <img src={shareIcon} alt="" width="16" height="16" />
              </button>
              <button type="button" className="reactionBtn" aria-label="More options">
                <img src={threeDotsMenuIcon} alt="" width="16" height="16" />
              </button>
            </div>
          )}
        </div>
      );

      // Pass postMetadataText and renderedPostContent for structured steps as well
      const postMetadataText = message.postMetadataText || '';
      const shouldFormatPost = !message.isStreaming && postMetadataText.length > 0;
      const formattedPostParts = shouldFormatPost ? parseMessageContent(postMetadataText) : [];
      const renderedPostContent = shouldFormatPost
        ? renderFormattedContent(formattedPostParts)
        : null;

      // Wrap with form plugin (always enabled for metadata detection)
      return (
        <FormMessagePlugin
          key={message.id}
          message={message}
          postMetadataText={postMetadataText}
          renderedPostContent={renderedPostContent}
          onFormResponse={async (responseText) => {
            // Send form response directly to API as a user message
            // Don't display in input box, just send it
            if (onSendMessage && responseText.trim()) {
              try {
                await onSendMessage(responseText);
              } catch (error) {
                console.error('Failed to send form response:', error);
              }
            }
          }}
        >
          {stepsContent}
        </FormMessagePlugin>
      );
    }

    // Regular assistant messages - apply formatting
    // Render pre-metadata text, form, and post-metadata text in correct order
    const preMetadataText = message.preMetadataText || '';
    const postMetadataText = message.postMetadataText || '';
    const hasMetadata = !!(preMetadataText || postMetadataText);

    // Format pre-metadata text
    const shouldFormatPre = !message.isStreaming && preMetadataText.length > 0;
    const formattedPreParts = shouldFormatPre ? parseMessageContent(preMetadataText) : [];
    const renderedPreContent = shouldFormatPre ? renderFormattedContent(formattedPreParts) : null;

    // Format post-metadata text
    const shouldFormatPost = !message.isStreaming && postMetadataText.length > 0;
    const formattedPostParts = shouldFormatPost ? parseMessageContent(postMetadataText) : [];
    const renderedPostContent = shouldFormatPost
      ? renderFormattedContent(formattedPostParts)
      : null;

    // Fallback to content if pre/post metadata not available (backward compatibility)
    const contentToFormat = message.content || '';
    const shouldFormat = !message.isStreaming && contentToFormat.length > 0 && !hasMetadata;
    const formattedParts = shouldFormat ? parseMessageContent(contentToFormat) : [];
    const renderedContent = shouldFormat ? renderFormattedContent(formattedParts) : null;

    const messageContent = (
      <div
        className={`app-chat__message app-chat__message--${message.role} ${
          message.isStreaming ? 'app-chat__message--streaming' : ''
        }`}
      >
        {/* Text before metadata */}
        {hasMetadata && preMetadataText && (
          <div className="app-chat__message-content">
            {message.isStreaming ? (
              <span>{preMetadataText || '\u00A0'}</span>
            ) : (
              renderedPreContent || preMetadataText || ''
            )}
          </div>
        )}

        {/* Show content if no metadata separation (backward compatibility) */}
        {!hasMetadata && (
          <div className="app-chat__message-content">
            {message.isStreaming ? (
              <span>{contentToFormat || '\u00A0'}</span>
            ) : (
              renderedContent || contentToFormat || ''
            )}
          </div>
        )}

        {/* Post-metadata text will be rendered after form by FormMessagePlugin */}

        {message.isStreaming && (
          <span className="app-chat__message-cursor" aria-hidden="true"></span>
        )}
        {!message.isStreaming && (
          <div className="reactionBar">
            <button type="button" className="reactionBtn" aria-label="Copy">
              <img src={copyIcon} alt="" width="16" height="16" />
            </button>
            <button type="button" className="reactionBtn" aria-label="Thumbs up">
              <img src={thumbsUpIcon} alt="" width="16" height="16" />
            </button>
            <button type="button" className="reactionBtn" aria-label="Thumbs down">
              <img src={thumbsDownIcon} alt="" width="16" height="16" />
            </button>
            <button type="button" className="reactionBtn" aria-label="Share">
              <img src={shareIcon} alt="" width="16" height="16" />
            </button>
            <button type="button" className="reactionBtn" aria-label="More options">
              <img src={threeDotsMenuIcon} alt="" width="16" height="16" />
            </button>
          </div>
        )}
      </div>
    );

    // Wrap with form plugin (always enabled for metadata detection)
    // Pass post-metadata text separately so it renders after forms
    return (
      <FormMessagePlugin
        key={message.id}
        message={message}
        postMetadataText={hasMetadata ? postMetadataText : undefined}
        renderedPostContent={hasMetadata && !message.isStreaming ? renderedPostContent : undefined}
        onFormResponse={async (responseText) => {
          // Send form response directly to API as a user message
          // Don't display in input box, just send it
          if (onSendMessage && responseText.trim()) {
            try {
              await onSendMessage(responseText);
            } catch (error) {
              console.error('Failed to send form response:', error);
            }
          }
        }}
      >
        {messageContent}
      </FormMessagePlugin>
    );
  };

  // Get header title
  const headerTitle = 'Chat';

  return (
    <LLMFormProvider>
      <aside className="app-chat">
        {/* Chat header */}
        <div className="app-chat__header">
          <div className="app-chat__header-title">{headerTitle}</div>
          <div className="app-chat__header-actions">
            <button
              type="button"
              className="app-chat__header-icon-btn"
              aria-label="Refresh chat"
              onClick={handleRefreshChat}
            >
              <img src={refreshIcon} alt="" width="18" height="18" />
            </button>
            <button
              type="button"
              className="app-chat__header-icon-btn"
              aria-label="Close chat"
              onClick={handleCloseChat}
            >
              <img src={threeDotsMenuIcon} alt="" width="3" height="15" />
            </button>
          </div>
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
              {/* Thinking loader - shown when streaming */}
              {isStreaming && (
                <div
                  className="app-chat__thinking-loader"
                  aria-live="polite"
                  aria-label="Assistant is thinking"
                >
                  <div className="app-chat__thinking-loader__spinner-wrapper">
                    <img
                      src={loaderIcon}
                      alt="Loading"
                      className="app-chat__thinking-loader__spinner-icon"
                    />
                  </div>
                  <span className="app-chat__thinking-loader__text">Thinking...</span>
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

        {/* Input area */}
        <div className="app-chat__input-wrapper">
          <div className="chatTextareaContainer">
            <input
              ref={fileInputRef}
              type="file"
              className="app-chat__file-input"
              onChange={handleFileChange}
              accept="*/*"
              aria-label="File upload"
              disabled={isLoading || isStreaming}
            />
            <textarea
              ref={textareaRef}
              className="chatTextarea"
              placeholder="Type here"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={handleInputKeyDown}
              disabled={isLoading || isStreaming}
              rows={1}
            />
            <div className="chatUtilityRow">
              <div className="leftUtilities">
                <button
                  type="button"
                  className="bubbleIcon"
                  aria-label="Attach file"
                  onClick={handleFileUploadClick}
                  disabled={isLoading || isStreaming}
                >
                  <img src={plusIcon} alt="" width="18" height="18" />
                </button>
                <div className="modelBubble">
                  <span className="modelBubble__text">Model</span>
                  <img src={chevronDownIcon} alt="" width="18" height="18" />
                </div>
              </div>
              <div className="rightUtilities">
                <button
                  type="button"
                  className="bubbleIcon"
                  aria-label="Voice input"
                  disabled={isLoading || isStreaming}
                >
                  <img src={microphoneIcon} alt="" width="18" height="18" />
                </button>
                <button
                  type="button"
                  className="bubbleIcon sendBubble"
                  aria-label="Send"
                  onClick={handleSendMessage}
                  disabled={isLoading || isStreaming || !inputValue.trim()}
                >
                  <img src={sendIcon} alt="" width="10" height="14" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </aside>
    </LLMFormProvider>
  );
};

export default ChatPanel;
