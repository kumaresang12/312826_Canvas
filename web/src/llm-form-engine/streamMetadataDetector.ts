/**
 * Stream Metadata Detector
 *
 * Detects and extracts metadata blocks from streaming content.
 * Handles chunked metadata, partial tags, and multiple blocks.
 */

import { extractAllMetadataBlocks } from './formMetadataParser';
import type { FormMetadata } from './types';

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
 * Note: cleanContent is not computed here to avoid O(n²) complexity on long streams
 * Callers should compute it on-demand if needed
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
        if (block.success && block.metadata) {
          const metaWithRaw: FormMetadata = { ...block.metadata, rawText: block.rawText };
          detectedMetadata.push(metaWithRaw);
          detector.detectedBlocks.push(metaWithRaw);
        }
      });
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
