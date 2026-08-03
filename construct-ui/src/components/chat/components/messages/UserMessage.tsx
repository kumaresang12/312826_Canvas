import React from 'react';
import './UserMessage.css';
import { Button } from '@riai/canvas-ui';
import { Download01, File01 } from '@untitledui/icons';

import type { ChatMessage, FileUploadItem } from '../../chatTypes';

interface UserMessageProps {
  message: ChatMessage;
  onDownloadFile?: (item: FileUploadItem) => void;
}

/**
 * Renders a user message bubble.
 * Shows text content and any file-upload bubbles attached to the message.
 */
export const UserMessage: React.FC<UserMessageProps> = ({ message, onDownloadFile }) => (
  <div className="chat-message chat-message--user">
    {message.fileUploads && message.fileUploads.length > 0 && (
      <div className="chat-message__files">
        {message.fileUploads.map((file, i) => (
          <div
            key={i}
            className={[
              'chat-message__file-bubble',
              file.uploading ? 'chat-message__file-bubble--uploading' : '',
            ].filter(Boolean).join(' ')}
          >
            <File01 aria-hidden className="chat-message__file-icon" />
            <span className="chat-message__file-name">{file.fileName}</span>
            {!file.uploading && file.downloadUrl && (
              <Button
                color="secondary"
                size="xs"
                iconLeading={Download01}
                aria-label={`Download ${file.fileName}`}
                onPress={() => onDownloadFile?.(file)}
                className="chat-message__file-download"
              />
            )}
            {file.uploading && (
              <span className="chat-message__file-uploading" aria-label="Uploading">…</span>
            )}
          </div>
        ))}
      </div>
    )}

    {message.content && (
      <div className="chat-message__bubble chat-message__bubble--user">
        <p className="chat-message__text">{message.content}</p>
      </div>
    )}
  </div>
);
