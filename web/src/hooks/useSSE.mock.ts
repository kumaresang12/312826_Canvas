/**
 * Mock SSE implementation for testing
 * Use this to test streaming functionality without a real backend
 */

import { useCallback, useEffect, useRef, useState } from 'react';

export interface SSEMessage {
  type: 'chunk' | 'phase' | 'complete' | 'error' | 'heartbeat';
  content?: string;
  phase?: string;
  phaseNumber?: number;
  messageId?: string;
  error?: string;
}

export interface UseSSEOptions {
  sessionId: string;
  onMessage?: (message: SSEMessage) => void;
  onComplete?: () => void;
  onError?: (error: Error) => void;
  enabled?: boolean;
}

export interface UseSSEReturn {
  isStreaming: boolean;
  error: Error | null;
  startStream: (userMessage: string) => void;
  stopStream: () => void;
}

/**
 * Mock SSE hook for testing
 * Simulates streaming responses with configurable delay
 */
export function useSSE(options: UseSSEOptions): UseSSEReturn {
  const { sessionId, onMessage, onComplete, enabled = true } = options;
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const chunkIndexRef = useRef(0);

  const stopStream = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    chunkIndexRef.current = 0;
    setIsStreaming(false);
  }, []);

  const startStream = useCallback(
    (userMessage: string) => {
      // Close any existing stream
      stopStream();

      if (!enabled || !sessionId) {
        return;
      }

      setIsStreaming(true);
      setError(null);
      chunkIndexRef.current = 0;

      // Mock streaming response with sample content
      const mockResponse = generateMockResponse(userMessage);
      const chunks = splitIntoChunks(mockResponse, 10); // Split into ~10 chunks

      const sendChunk = (index: number) => {
        if (index >= chunks.length) {
          // Stream complete
          setIsStreaming(false);
          onComplete?.();
          return;
        }

        const chunk = chunks[index];
        chunkIndexRef.current = index + 1;

        // Send chunk message
        onMessage?.({
          type: 'chunk',
          content: chunk,
        });

        // Schedule next chunk (simulate network delay)
        timeoutRef.current = setTimeout(
          () => {
            sendChunk(index + 1);
          },
          50 + Math.random() * 100
        ); // 50-150ms delay per chunk
      };

      // Start sending chunks
      sendChunk(0);
    },
    [sessionId, enabled, onMessage, onComplete, stopStream]
  );

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopStream();
    };
  }, [stopStream, sessionId]);

  return {
    isStreaming,
    error,
    startStream,
    stopStream,
  };
}

/**
 * Generate a mock response based on user message
 */
function generateMockResponse(userMessage: string): string {
  // Sample responses with formatting examples
  const responses = [
    `# Strategic Analysis

I've analyzed your request about "${userMessage}". Here's my assessment:

## Key Findings

- **Primary Opportunity**: Significant potential for growth
- **Risk Factors**: Moderate, manageable with proper planning
- **Timeline**: 3-6 months for full implementation

## Recommended Approach

Phase 1: Foundation
- Establish baseline metrics
- Set up monitoring systems
- Define success criteria

Phase 2: Implementation
- Roll out core features
- Gather user feedback
- Iterate based on data

Phase 3: Optimization
- Fine-tune performance
- Scale infrastructure
- Expand capabilities

## Next Steps

Would you like me to dive deeper into any specific phase?`,

    `# Action Plan

Based on your input: "${userMessage}", I recommend the following:

## Immediate Actions

- Review current state
- Identify gaps
- Prioritize initiatives

## Strategic Phases

Phase 1: Assessment
Complete a thorough analysis of the current situation and identify key areas for improvement.

Phase 2: Planning
Develop a detailed roadmap with clear milestones and success metrics.

Phase 3: Execution
Implement the plan with regular checkpoints and adjustments.

Let's start with Phase 1. What specific area would you like to focus on?`,

    `# Analysis Results

Here's what I found regarding "${userMessage}":

## Summary

The analysis reveals several important insights that can guide your strategy.

## Detailed Breakdown

- **Category A**: High priority items
- **Category B**: Medium priority items  
- **Category C**: Lower priority, but still valuable

## Strategic Phases

Phase 1: Initial Review
- Gather all relevant data
- Perform initial analysis
- Identify key patterns

Phase 2: Deep Dive
- Detailed investigation
- Stakeholder interviews
- Comprehensive documentation

Phase 3: Recommendations
- Actionable insights
- Implementation roadmap
- Success metrics

Would you like to proceed with Phase 1?`,
  ];

  // Return a random response or cycle through them
  const index = Math.floor(Math.random() * responses.length);
  return responses[index];
}

/**
 * Split text into chunks for streaming simulation
 */
function splitIntoChunks(text: string, numChunks: number): string[] {
  const chunks: string[] = [];
  const chunkSize = Math.ceil(text.length / numChunks);

  for (let i = 0; i < text.length; i += chunkSize) {
    chunks.push(text.slice(i, i + chunkSize));
  }

  return chunks;
}
