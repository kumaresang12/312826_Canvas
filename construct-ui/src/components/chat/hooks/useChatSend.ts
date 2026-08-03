import { useCallback, useRef } from 'react';

import type { SendOptions } from '../types';

interface UseChatSendOptions {
  chatSessionId?: string;
  onSendMessage?: (content: string, model?: string, options?: SendOptions) => Promise<void>;
  onAddFileUploadMessages?: (files: File[], content?: string, isInitialCombined?: boolean) => void;
  startTextStreamOnly?: (content: string, onComplete?: () => void, options?: SendOptions) => void;
  onStartUploadStream?: () => void;
  clearUploadStreaming?: () => void;
  onFailUploadStream?: () => void;
  processSSEMessage?: (event: import('../useSSE').SSEMessage) => void;
  apiBaseUrl?: string;
}

interface UseChatSendReturn {
  handleSend: (
    input: string,
    files: File[],
    model: string,
    agent: string,
    onClearFiles: () => void,
  ) => Promise<void>;
  uploadFiles: (files: File[], chatId: string) => Promise<void>;
}

const DEFAULT_API_BASE = '';

/**
 * Encapsulates the four send paths from ChatPanel:
 *
 * 1. Text-only → `onSendMessage`
 * 2. Ask mode + files → upload then `startTextStreamOnly`
 * 3. Text + files combined → `onAddFileUploadMessages` + upload
 * 4. Files only → upload only
 *
 * File uploads POST multipart to `/v1/artifact/upload?chat_id=…`
 * and pipe SSE response lines into `processSSEMessage`.
 */
export function useChatSend({
  chatSessionId,
  onSendMessage,
  onAddFileUploadMessages,
  startTextStreamOnly,
  onStartUploadStream,
  clearUploadStreaming,
  onFailUploadStream,
  processSSEMessage,
  apiBaseUrl = DEFAULT_API_BASE,
}: UseChatSendOptions): UseChatSendReturn {
  const uploadInFlightRef = useRef(false);

  const uploadFiles = useCallback(
    async (files: File[], chatId: string) => {
      if (uploadInFlightRef.current) return;
      uploadInFlightRef.current = true;
      onStartUploadStream?.();

      try {
        const formData = new FormData();
        files.forEach((f) => formData.append('files', f));

        const response = await fetch(
          `${apiBaseUrl}/v1/artifact/upload?chat_id=${encodeURIComponent(chatId)}`,
          { method: 'POST', body: formData, credentials: 'include' },
        );

        if (!response.ok || !response.body) {
          onFailUploadStream?.();
          return;
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';

          for (const line of lines) {
            if (!line.startsWith('data: ')) continue;
            try {
              const msg = JSON.parse(line.slice(6));
              processSSEMessage?.(msg);
            } catch {
              // malformed chunk — skip
            }
          }
        }

        clearUploadStreaming?.();
      } catch {
        onFailUploadStream?.();
      } finally {
        uploadInFlightRef.current = false;
      }
    },
    [apiBaseUrl, onStartUploadStream, clearUploadStreaming, onFailUploadStream, processSSEMessage],
  );

  const handleSend = useCallback(
    async (
      input: string,
      files: File[],
      model: string,
      agent: string,
      onClearFiles: () => void,
    ) => {
      const trimmed = input.trim();
      const hasText = trimmed.length > 0;
      const hasFiles = files.length > 0;
      const isAskMode = agent === 'Ask';
      const chatId = chatSessionId ?? '';

      if (!hasText && !hasFiles) return;

      // Path 1: text only
      if (hasText && !hasFiles) {
        await onSendMessage?.(trimmed, model, { askMode: isAskMode ? true : null });
        return;
      }

      // Path 2: ask mode + files
      if (isAskMode && hasFiles) {
        if (hasText) {
          startTextStreamOnly?.(trimmed, undefined, { askMode: true });
        }
        onClearFiles();
        await uploadFiles(files, chatId);
        return;
      }

      // Path 3: text + files combined
      if (hasText && hasFiles) {
        onAddFileUploadMessages?.(files, trimmed, true);
        onClearFiles();
        await uploadFiles(files, chatId);
        return;
      }

      // Path 4: files only
      onAddFileUploadMessages?.(files);
      onClearFiles();
      await uploadFiles(files, chatId);
    },
    [chatSessionId, onSendMessage, onAddFileUploadMessages, startTextStreamOnly, uploadFiles],
  );

  return { handleSend, uploadFiles };
}
