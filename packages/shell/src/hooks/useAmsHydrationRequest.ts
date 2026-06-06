import { useRef, useEffect, useState } from "react";
import type { AmsHydrationRequest } from "../stores/useAmsSessionHydrationStore";
import { useAmsSessionHydrationStore } from "../stores/useAmsSessionHydrationStore";

interface UseAmsHydrationRequestResult {
  request: AmsHydrationRequest | null;
  chatSessionId: string;
  isNewRequest: boolean;
}

/**
 * Custom hook to handle AMS hydration request deduplication and validation.
 * Automatically prevents duplicate processing of the same request.
 * 
 * Returns:
 * - request: The current AMS hydration request
 * - chatSessionId: Trimmed and validated chat session ID (empty string if invalid)
 * - isNewRequest: Whether this is a new request (hasn't been processed yet)
 */
export function useAmsHydrationRequest(): UseAmsHydrationRequestResult {
  const request = useAmsSessionHydrationStore((s) => s.request);
  const requestId = useAmsSessionHydrationStore((s) => s.requestId);
  const lastHandledIdRef = useRef<number>(0);
  const [isNewRequest, setIsNewRequest] = useState(false);

  // Extract and validate chatSessionId from request
  const chatSessionId =
    typeof request?.chatSessionId === "string"
      ? request.chatSessionId.trim()
      : "";

  // Determine if this is a new request
  useEffect(() => {
    const isNew =
      requestId > 0 && lastHandledIdRef.current !== requestId && !!chatSessionId;
    
    if (isNew) {
      lastHandledIdRef.current = requestId;
    }
    
    setIsNewRequest(isNew);
  }, [requestId, chatSessionId]);

  return {
    request,
    chatSessionId,
    isNewRequest,
  };
}
