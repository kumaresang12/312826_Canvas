import { useEffect } from 'react';

/**
 * System Event Metadata Interface
 *
 * Defines the structure of metadata sent with llm-system-event
 */
export interface SystemEventMetadata {
  event?: string; // Event type identifier (e.g., "journey_created")
  journey_id?: string; // Journey identifier (if applicable)
  message?: string; // Human-readable message
  [key: string]: unknown; // Additional metadata fields
}

/**
 * System Event Handler Type
 */
export type SystemEventHandler = (metadata: SystemEventMetadata) => void;

/**
 * Custom hook to subscribe to LLM system events
 *
 * @param handler - Function to call when system event is received
 *
 * @example
 * ```tsx
 * useSystemEvent((metadata) => {
 *   if (metadata.event === 'journey_created' && metadata.journey_id) {
 *     navigate(`/journey/${metadata.journey_id}`);
 *   }
 * });
 * ```
 */
export function useSystemEvent(handler: SystemEventHandler): void {
  useEffect(() => {
    const handleSystemEvent = (event: Event) => {
      const customEvent = event as CustomEvent<SystemEventMetadata>;
      handler(customEvent.detail);
    };

    window.addEventListener('llm-system-event', handleSystemEvent);

    // Cleanup: Remove listener on unmount
    return () => {
      window.removeEventListener('llm-system-event', handleSystemEvent);
    };
  }, [handler]); // Include handler in deps - if handler changes, re-subscribe
}
