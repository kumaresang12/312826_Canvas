/**
 * Mock chat streaming helper
 * Simulates the real streaming API using async generators
 * Can be swapped with real API implementation without UI changes
 */

export type StreamEvent =
  | { type: 'stream_start' }
  | { type: 'content'; content: string }
  | { type: 'stream_end' };

/**
 * Exact content chunks from the real API response
 */
const MOCK_RESPONSE_CHUNKS = [
  'Hi',
  ' \u2014', // em dash
  ' how',
  ' can',
  ' I',
  ' help',
  ' with',
  ' your',
  ' journey',
  ' today',
  '?\n\n',
  '-',
  ' What',
  '\u2019s', // right single quotation mark
  ' the',
  ' main',
  ' goal',
  ' of',
  ' the',
  ' journey',
  '?\n',
  '-',
  ' Which',
  ' systems',
  ' or',
  ' platforms',
  ' should',
  ' it',
  ' connect',
  ' (',
  'e',
  '.g',
  '.',
  ',',
  ' CRM',
  ',',
  ' email',
  ',',
  ' SMS',
  ')?',
];

/**
 * Mock chat stream async generator
 * Emits events one by one with realistic delays
 *
 * @param delayMs - Delay between chunks in milliseconds (default: 40ms)
 * @returns AsyncGenerator that yields StreamEvent objects
 *
 * @example
 * ```ts
 * for await (const event of mockChatStream()) {
 *   if (event.type === 'stream_start') {
 *     startNewAssistantMessage();
 *   } else if (event.type === 'content') {
 *     appendToAssistantMessage(event.content);
 *   } else if (event.type === 'stream_end') {
 *     finalizeAssistantMessage();
 *   }
 * }
 * ```
 */
export async function* mockChatStream(
  delayMs: number = 40
): AsyncGenerator<StreamEvent, void, unknown> {
  // Emit stream_start
  yield { type: 'stream_start' };

  // Emit content chunks one by one with delay
  for (const chunk of MOCK_RESPONSE_CHUNKS) {
    await new Promise((resolve) => setTimeout(resolve, delayMs));
    yield { type: 'content', content: chunk };
  }

  // Emit stream_end
  yield { type: 'stream_end' };
}
