/**
 * Stream Metadata Detector
 *
 * Detects and extracts metadata blocks from streaming content.
 * Handles chunked metadata, partial tags, and multiple blocks.
 */

import { extractAllMetadataBlocks, parseFormMetadata } from './formMetadataParser';
import type { FormMetadata } from './types';

/** When metadata has only one field and its type is HIDDEN (e.g. ConversationTitle), do not render in chat (no form card). */
export function isMetadataSingleHiddenOnly(meta: FormMetadata): boolean {
  const fields = meta.fields;
  return Array.isArray(fields) && fields.length === 1 && fields[0].type === 'hidden';
}

export interface MetadataDetectionState {
  buffer: string;
  capturing: boolean;
  detectedBlocks: FormMetadata[];
}

/**
 * Initialize metadata detection state
 */
export function createMetadataDetector(): MetadataDetectionState {
  return {
    buffer: '',
    capturing: false,
    detectedBlocks: [],
  };
}

/**
 * Process a stream chunk and detect metadata blocks
 * Returns detected metadata blocks
 * Supports:
 * 1. <metadata>...</metadata> blocks
 * 2. Standalone <field .../> (e.g. ConversationTitle) without wrapper - so /stream can send raw fields
 */
export function processStreamChunk(
  chunk: string,
  detector: MetadataDetectionState
): {
  detectedMetadata: FormMetadata[];
  hasNewMetadata: boolean;
} {
  detector.buffer += chunk;

  const detectedMetadata: FormMetadata[] = [];

  // 1) Process wrapped <metadata>...</metadata> blocks
  while (true) {
    const start = detector.buffer.indexOf('<metadata>');
    const end = detector.buffer.indexOf('</metadata>');

    // No complete block yet
    if (start === -1 || end === -1) break;

    // Ensure valid order
    if (end < start) {
      detector.buffer = detector.buffer.slice(end + '</metadata>'.length);
      continue;
    }

    // Extract full metadata block
    const fullBlock = detector.buffer.slice(start, end + '</metadata>'.length);

    // Remove parsed block from buffer FIRST (prevents re-parsing + race)
    detector.buffer = detector.buffer.slice(end + '</metadata>'.length);

    // Parse ONLY full block
    const parsed = extractAllMetadataBlocks(fullBlock);

    if (parsed.length > 0) {
      parsed.forEach((block) => {
        if (block.success && block.metadata && !isMetadataSingleHiddenOnly(block.metadata)) {
          const metaWithRaw: FormMetadata = { ...block.metadata, rawText: block.rawText };
          detectedMetadata.push(metaWithRaw);
          detector.detectedBlocks.push(metaWithRaw);
        }
      });
    }
  }

  // 2) Process standalone <field .../> (no <metadata> wrapper) so stream can send e.g. ConversationTitle directly
  while (detector.buffer.indexOf('<metadata>') === -1) {
    const hasCompleteField =
      detector.buffer.includes('<field') &&
      (detector.buffer.includes('/>') || detector.buffer.includes('</field>'));
    if (!hasCompleteField) break;

    const parsed = parseFormMetadata(detector.buffer);
    if (
      !parsed.success ||
      !parsed.metadata ||
      !parsed.metadata.fields ||
      parsed.metadata.fields.length === 0
    ) {
      break;
    }

    if (isMetadataSingleHiddenOnly(parsed.metadata)) {
      if (parsed.rawText) {
        detector.buffer = detector.buffer.replace(parsed.rawText, '');
      }
      // continue loop to look for more standalone fields
    } else {
      const metaWithRaw: FormMetadata = { ...parsed.metadata, rawText: parsed.rawText };
      detectedMetadata.push(metaWithRaw);
      detector.detectedBlocks.push(metaWithRaw);
      if (parsed.rawText) {
        detector.buffer = detector.buffer.replace(parsed.rawText, '');
      } else {
        break;
      }
    }
  }

  return {
    detectedMetadata,
    hasNewMetadata: detectedMetadata.length > 0,
  };
}

/**
 * Reset detector state (e.g., for new message)
 */
export function resetMetadataDetector(detector: MetadataDetectionState): void {
  detector.buffer = '';
  detector.capturing = false;
  detector.detectedBlocks = [];
}
