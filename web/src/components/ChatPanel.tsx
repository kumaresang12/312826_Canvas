import { EllipseLoader } from '@reinvention-ai/canvas-core';
import React, { useCallback, useEffect, useRef, useState } from 'react';

import { API_BASE_URL } from '../api/session-api';
import { getAccessToken } from '../auth/authUtils';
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
import { LLMFormProvider, useLLMForm } from '../llm-form-engine';
import { DynamicFormRenderer } from '../llm-form-engine/DynamicFormRenderer';
import { FormMessagePlugin } from '../llm-form-engine/FormMessagePlugin';
import { GlobalMetadataSubmit } from '../llm-form-engine/GlobalMetadataSubmit';

import { MarkdownRenderer } from './chat/MarkdownRenderer';
import StepsRenderer from './chat/StepsRenderer';

interface ChatPanelProps {
  messages: ChatMessage[];
  isLoading?: boolean;
  isStreaming?: boolean;
  onSendMessage?: (content: string) => Promise<void>;
  onCloseChat?: () => void;
  onMetadataSubmit?: (messageId: string) => void; // Callback when metadata form is submitted
  projectId?: string;
  chatSessionId?: string;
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
// Inner component that uses the hook (must be inside LLMFormProvider)
const ChatPanelContent: React.FC<ChatPanelProps> = ({
  messages,
  isLoading = false,
  isStreaming: isStreamingProp = false,
  onSendMessage,
  onCloseChat,
  onMetadataSubmit,
  projectId,
  chatSessionId,
}) => {
  // 🔥 CRITICAL: Hook is called inside LLMFormProvider context
  const { state: formState } = useLLMForm();

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const [_isUserScrolling, setIsUserScrolling] = useState(false);
  const [shouldAutoScroll, setShouldAutoScroll] = useState(true);
  const scrollTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastScrollTopRef = useRef(0);
  const [inputValue, setInputValue] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [uploadingMap, setUploadingMap] = useState<Record<string, boolean>>({});
  const [uploadedFileNames, setUploadedFileNames] = useState<Set<string>>(new Set());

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

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    setSelectedFiles((prev) => [...prev, ...files]);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleRemoveFile = (index: number) => {
    setSelectedFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const uploadSingleFile = useCallback(
    async (file: File) => {
      if (!projectId || !chatSessionId) {
        throw new Error('Upload unavailable: missing project or chat session');
      }
      const formData = new FormData();
      formData.append('file', file);
      setUploadingMap((prev) => ({ ...prev, [file.name]: true }));
      try {
        const token = getAccessToken();
        // Same pattern as session-api: empty API_BASE_URL => relative /v1/* (Vite proxy forwards)
        const url = `${API_BASE_URL}/v1/artifact/upload/${projectId}/${chatSessionId}`;
        const res = await fetch(url, {
          method: 'POST',
          body: formData,
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (!res.ok) throw new Error(`Upload failed: ${res.status}`);
      } finally {
        setUploadingMap((prev) => ({ ...prev, [file.name]: false }));
      }
    },
    [projectId, chatSessionId]
  );

  const uploadFilesSequentially = useCallback(
    async (files: File[]) => {
      for (const file of files) {
        await uploadSingleFile(file);
      }
    },
    [uploadSingleFile]
  );

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ file_name: string }>).detail;
      if (detail?.file_name) {
        setUploadedFileNames((prev) => new Set([...prev, detail.file_name]));
      }
    };
    window.addEventListener('chat-upload-complete', handler);
    return () => window.removeEventListener('chat-upload-complete', handler);
  }, []);

  // Auto-resize textarea
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${textareaRef.current.scrollHeight}px`;
    }
  }, [inputValue]);

  const canSend = inputValue.trim().length > 0 || selectedFiles.length > 0;

  const handleSendMessage = async () => {
    if (!canSend || isLoading || isStreaming) return;

    const trimmedValue = inputValue.trim();
    const filesToUpload = [...selectedFiles];

    try {
      if (filesToUpload.length > 0) {
        if (!projectId || !chatSessionId) {
          console.error('Cannot upload files: missing projectId or chatSessionId', {
            projectId,
            chatSessionId,
          });
          return;
        }
        console.log('Files to upload:', filesToUpload);
        console.log('Calling upload endpoint...');
        await uploadFilesSequentially(filesToUpload);
      }

      if (trimmedValue.length > 0 && onSendMessage) {
        await onSendMessage(trimmedValue);
      }

      setInputValue('');
      setSelectedFiles([]);
      setUploadedFileNames(new Set());
    } catch (error) {
      console.error('Failed to send message or upload:', error);
      if (trimmedValue) setInputValue(trimmedValue);
    }
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  // Helper function to determine if reactions should be shown
  const shouldShowReactions = (message: ChatMessage): boolean => {
    if (message.role !== 'assistant') {
      return false;
    }

    // Must not be streaming
    if (message.isStreaming) {
      return false;
    }

    // Must be final (streaming finished)
    if (!message.isFinal) {
      return false;
    }

    // If message has metadata, it must be submitted
    // If no metadata, reactions can show
    if (message.hasMetadata) {
      return message.metadataSubmitted === true;
    }

    // No metadata - reactions can show
    return true;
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
          {shouldShowReactions(message) && (
            <div className="reactionBar">
              <button type="button" className="reactionBtn" aria-label="Copy">
                <img src={copyIcon} alt="" width="20" height="20" />
              </button>
              <button type="button" className="reactionBtn" aria-label="Thumbs up">
                <img src={thumbsUpIcon} alt="" width="20" height="20" />
              </button>
              <button type="button" className="reactionBtn" aria-label="Thumbs down">
                <img src={thumbsDownIcon} alt="" width="20" height="20" />
              </button>
              <button type="button" className="reactionBtn" aria-label="Share">
                <img src={shareIcon} alt="" width="20" height="20" />
              </button>
              <button type="button" className="reactionBtn" aria-label="More options">
                <img src={threeDotsMenuIcon} alt="" width="20" height="20" />
              </button>
            </div>
          )}
        </div>
      );

      // Pass postMetadataText for structured steps as well
      const postMetadataText = message.postMetadataText || '';

      // Wrap with form plugin (always enabled for metadata detection)
      return (
        <FormMessagePlugin
          key={message.id}
          message={message}
          postMetadataText={postMetadataText}
          renderedPostContent={
            postMetadataText ? <MarkdownRenderer content={postMetadataText} /> : undefined
          }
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
          onMetadataSubmit={(messageId) => {
            // Mark metadata as submitted for this message
            onMetadataSubmit?.(messageId);
          }}
        >
          {stepsContent}
        </FormMessagePlugin>
      );
    }

    // 🔥 NEW ARCHITECTURE: Render parts sequentially (preserves stream order)
    // Forms are already registered via metadata-detected events in useSession
    if (message.parts && message.parts.length > 0) {
      // Get all forms for this message from LLMFormContext (formState is from top-level hook)
      const messageForms = formState.forms.filter((f) => f.messageId === message.id);
      const hasMetadataForms = messageForms.length > 0 && !message.isStreaming;

      const messageContent = (
        <div
          className={`app-chat__message app-chat__message--${message.role} ${
            message.isStreaming ? 'app-chat__message--streaming' : ''
          }`}
        >
          {/* Render parts in stream order */}
          {message.parts.map((part, index) => {
            const key =
              part.type === 'metadata'
                ? `meta-${message.id}-${part.value.instanceId || index}`
                : `text-${message.id}-${index}`;

            if (part.type === 'text') {
              return (
                <div key={key} className="app-chat__message-content">
                  <MarkdownRenderer content={part.value || '\u00A0'} />
                </div>
              );
            }

            if (part.type === 'metadata') {
              const instanceId = part.value.instanceId || `form_${message.id}_${index}`;
              const formId = `form-${message.id}-${instanceId}`;

              return (
                <div key={key} className="app-chat__message-form">
                  <DynamicFormRenderer
                    formId={formId}
                    onFormSubmit={async (responseText) => {
                      if (onSendMessage && responseText.trim()) {
                        try {
                          await onSendMessage(responseText);
                        } catch (error) {
                          console.error('Failed to send form response:', error);
                        }
                      }
                    }}
                  />
                </div>
              );
            }

            return null;
          })}

          {/* Render global CTA button after all metadata parts */}
          {hasMetadataForms && (
            <div key={`global-cta-${message.id}`} className="app-chat__message-form-wrapper">
              <GlobalMetadataSubmit
                allForms={messageForms}
                onFormSubmit={async (responseText) => {
                  if (onSendMessage && responseText.trim()) {
                    try {
                      await onSendMessage(responseText);
                      // Mark metadata as submitted
                      if (onMetadataSubmit) {
                        onMetadataSubmit(message.id);
                      }
                    } catch (error) {
                      console.error('Failed to send form response:', error);
                    }
                  }
                }}
              />
            </div>
          )}

          {message.isStreaming && (
            <span className="app-chat__message-cursor" aria-hidden="true"></span>
          )}
          {shouldShowReactions(message) && (
            <div className="reactionBar">
              <button type="button" className="reactionBtn" aria-label="Copy">
                <img src={copyIcon} alt="" width="20" height="20" />
              </button>
              <button type="button" className="reactionBtn" aria-label="Thumbs up">
                <img src={thumbsUpIcon} alt="" width="20" height="20" />
              </button>
              <button type="button" className="reactionBtn" aria-label="Thumbs down">
                <img src={thumbsDownIcon} alt="" width="20" height="20" />
              </button>
              <button type="button" className="reactionBtn" aria-label="Share">
                <img src={shareIcon} alt="" width="20" height="20" />
              </button>
              <button type="button" className="reactionBtn" aria-label="More options">
                <img src={threeDotsMenuIcon} alt="" width="20" height="20" />
              </button>
            </div>
          )}
        </div>
      );

      return messageContent;
    }

    // FALLBACK: Old architecture (backward compatibility)
    // Render pre-metadata text, form, and post-metadata text in correct order
    const preMetadataText = message.preMetadataText || '';
    const postMetadataText = message.postMetadataText || '';
    const hasMetadata = !!(preMetadataText || postMetadataText);

    // Fallback to content if pre/post metadata not available (backward compatibility)
    const contentToFormat = message.content || '';

    const messageContent = (
      <div
        className={`app-chat__message app-chat__message--${message.role} ${
          message.isStreaming ? 'app-chat__message--streaming' : ''
        }`}
      >
        {/* Text before metadata - render with markdown support */}
        {hasMetadata && preMetadataText && (
          <div className="app-chat__message-content">
            <MarkdownRenderer content={preMetadataText || '\u00A0'} />
          </div>
        )}

        {/* Show content if no metadata separation (backward compatibility) - render with markdown support */}
        {!hasMetadata && (
          <div className="app-chat__message-content">
            <MarkdownRenderer content={contentToFormat || '\u00A0'} />
          </div>
        )}

        {message.isStreaming && (
          <span className="app-chat__message-cursor" aria-hidden="true"></span>
        )}
        {shouldShowReactions(message) && (
          <div className="reactionBar">
            <button type="button" className="reactionBtn" aria-label="Copy">
              <img src={copyIcon} alt="" width="20" height="20" />
            </button>
            <button type="button" className="reactionBtn" aria-label="Thumbs up">
              <img src={thumbsUpIcon} alt="" width="20" height="20" />
            </button>
            <button type="button" className="reactionBtn" aria-label="Thumbs down">
              <img src={thumbsDownIcon} alt="" width="20" height="20" />
            </button>
            <button type="button" className="reactionBtn" aria-label="Share">
              <img src={shareIcon} alt="" width="20" height="20" />
            </button>
            <button type="button" className="reactionBtn" aria-label="More options">
              <img src={threeDotsMenuIcon} alt="" width="20" height="20" />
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
        renderedPostContent={
          hasMetadata && postMetadataText ? (
            <MarkdownRenderer content={postMetadataText} />
          ) : undefined
        }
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
        onMetadataSubmit={(messageId) => {
          // Mark metadata as submitted for this message
          onMetadataSubmit?.(messageId);
        }}
      >
        {messageContent}
      </FormMessagePlugin>
    );
  };

  // Get header title
  const headerTitle = 'Chat';

  return (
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
            <img src={refreshIcon} alt="" width="20" height="20" />
          </button>
          <button
            type="button"
            className="app-chat__header-icon-btn"
            aria-label="Close chat"
            onClick={handleCloseChat}
          >
            <img src={threeDotsMenuIcon} alt="" width="20" height="20" />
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
                    className="app-chat__thinking-loader__spinner-icon svg-icon"
                    width={20}
                    height={20}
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
            id="chatFileUpload"
            type="file"
            multiple
            hidden
            className="app-chat__file-input"
            onChange={handleFileSelect}
            accept="*/*"
            aria-label="File upload"
            disabled={isLoading || isStreaming}
          />
          {selectedFiles.length > 0 && (
            <div className="filePreviewContainer">
              {selectedFiles.map((file, index) => (
                <div
                  className="fileCard"
                  key={`${file.name}-${file.size}-${file.lastModified}-${index}`}
                >
                  <span className="fileCard__icon" aria-hidden="true">
                    📎
                  </span>
                  <div className="fileMeta">
                    <div className="fileName">{file.name}</div>
                    <div className="fileType">{file.type || 'File'}</div>
                  </div>
                  {uploadedFileNames.has(file.name) && (
                    <span className="fileCard__uploaded">Uploaded</span>
                  )}
                  <button
                    type="button"
                    className="fileCard__remove"
                    onClick={() => handleRemoveFile(index)}
                    aria-label={`Remove ${file.name}`}
                    disabled={isLoading || isStreaming}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}
          {Object.values(uploadingMap).some(Boolean) && (
            <div className="capturingState">
              <img
                src={loaderIcon}
                alt=""
                width="18"
                height="18"
                className="capturingState__loader"
              />
              <span>Capturing ...</span>
            </div>
          )}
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
                <img src={plusIcon} alt="" width="20" height="20" />
              </button>
              <div className="modelBubble">
                <span className="modelBubble__text">Model</span>
                <img src={chevronDownIcon} alt="" width="20" height="20" />
              </div>
            </div>
            <div className="rightUtilities">
              <button
                type="button"
                className="bubbleIcon"
                aria-label="Voice input"
                disabled={isLoading || isStreaming}
              >
                <img src={microphoneIcon} alt="" width="20" height="20" />
              </button>
              <button
                type="button"
                className={`bubbleIcon sendBubble sendBtn ${canSend ? 'active' : ''}`}
                aria-label="Send"
                onClick={handleSendMessage}
                disabled={isLoading || isStreaming || !canSend}
              >
                <img src={sendIcon} alt="" width="20" height="20" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
};

// Outer component that provides LLMFormProvider context
const ChatPanel: React.FC<ChatPanelProps> = (props) => {
  return (
    <LLMFormProvider>
      <ChatPanelContent {...props} />
    </LLMFormProvider>
  );
};

export default ChatPanel;
