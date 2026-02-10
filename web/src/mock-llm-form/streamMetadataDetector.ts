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
 * Returns detected metadata blocks and cleaned content (without metadata tags)
 */
export function processStreamChunk(
  chunk: string,
  detector: MetadataDetectionState
): {
  detectedMetadata: FormMetadata[];
  cleanContent: string;
  hasNewMetadata: boolean;
} {
  let hasNewMetadata = false;
  const newMetadataBlocks: FormMetadata[] = [];

  // Add chunk to buffer
  detector.buffer += chunk;

  // Check for metadata start tag
  if (detector.buffer.includes('<metadata>')) {
    detector.capturing = true;
  }

  // If capturing, check for complete metadata blocks
  if (detector.capturing) {
    // Extract all complete metadata blocks
    const allBlocks = extractAllMetadataBlocks(detector.buffer);

    // Check if we have new blocks
    if (allBlocks.length > detector.detectedBlocks.length) {
      hasNewMetadata = true;
      // Get only the new blocks
      const newBlocks = allBlocks.slice(detector.detectedBlocks.length);
      const validMetadata = newBlocks
        .map((b) => b.metadata)
        .filter(
          (metadata): metadata is FormMetadata => metadata !== null && metadata !== undefined
        );
      newMetadataBlocks.push(...validMetadata);
      detector.detectedBlocks.push(...newMetadataBlocks);
    }

    // Check if we've completed a metadata block
    const lastMetadataEnd = detector.buffer.lastIndexOf('</metadata>');
    if (lastMetadataEnd !== -1) {
      // We've seen at least one complete metadata block
      // Keep buffer for potential additional blocks, but mark as not actively capturing
      // unless there's another <metadata> tag after the last </metadata>
      const afterLastEnd = detector.buffer.slice(lastMetadataEnd + '</metadata>'.length);
      detector.capturing = afterLastEnd.includes('<metadata>');
    }
  }

  // Remove metadata tags from content for display
  const cleanContent = detector.buffer.replace(/<metadata>[\s\S]*?<\/metadata>/gi, '');

  return {
    detectedMetadata: newMetadataBlocks,
    cleanContent,
    hasNewMetadata,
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
