/**
 * Stream Decoder Utilities
 * Handles decoding and parsing of streamed JSON content
 */

/**
 * Escape control characters in JSON string values
 * JSON doesn't allow unescaped control characters, so we need to escape them
 * This function only escapes control characters inside string values (between quotes)
 */
function escapeControlCharactersInStrings(jsonString: string): string {
  let result = '';
  let inString = false;
  let escapeNext = false;

  for (let i = 0; i < jsonString.length; i++) {
    const char = jsonString[i];
    const prevChar = i > 0 ? jsonString[i - 1] : '';

    if (escapeNext) {
      result += char;
      escapeNext = false;
      continue;
    }

    if (char === '\\') {
      escapeNext = true;
      result += char;
      continue;
    }

    if (char === '"' && prevChar !== '\\') {
      inString = !inString;
      result += char;
      continue;
    }

    if (inString) {
      // Inside a string value - escape control characters
      if (char === '\n') {
        result += '\\n';
      } else if (char === '\r') {
        result += '\\r';
      } else if (char === '\t') {
        result += '\\t';
      } else if (char === '\f') {
        result += '\\f';
      } else if (char === '\b') {
        result += '\\b';
      } else if (char.charCodeAt(0) >= 0x00 && char.charCodeAt(0) <= 0x1f) {
        // Other control characters (0x00-0x1F)
        const code = char.charCodeAt(0);
        result += `\\u${code.toString(16).padStart(4, '0')}`;
      } else {
        result += char;
      }
    } else {
      // Outside string - keep as is
      result += char;
    }
  }

  return result;
}

/**
 * Decode escape sequences in streamed text
 * Converts escaped characters to their actual values (for display)
 * NOTE: This is for final display, not for JSON parsing
 */
export function decodeStreamText(text: string): string {
  return text
    .replace(/\\n/g, '\n')
    .replace(/\\u2019/g, "'")
    .replace(/\\"/g, '"')
    .replace(/\\'/g, "'")
    .replace(/\\\\/g, '\\');
}

/**
 * Process final streamed response
 * Decodes and parses JSON safely
 * Handles unescaped control characters in the JSON string
 */
export function processStreamedJSON(buffer: string): {
  success: boolean;
  data?: unknown;
  error?: Error;
} {
  // Quick check: if it doesn't look like JSON, return early without logging errors
  const trimmed = buffer.trim();
  if (!trimmed.startsWith('[') && !trimmed.startsWith('{')) {
    return {
      success: false,
      error: new Error('Content does not appear to be JSON'),
    };
  }

  try {
    // First, try parsing as-is (in case it's already valid JSON)
    try {
      const parsed = JSON.parse(buffer);
      return { success: true, data: parsed };
    } catch {
      // If that fails, try escaping control characters inside string values
      try {
        const escaped = escapeControlCharactersInStrings(buffer);
        const parsed = JSON.parse(escaped);
        return { success: true, data: parsed };
      } catch (secondError) {
        const error =
          secondError instanceof Error ? secondError : new Error('Failed to parse streamed JSON');
        // Only log error if it actually looked like JSON (to avoid noise from plain text)
        if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
          console.error('Failed to parse streamed JSON after escaping control characters:', error);
          console.error('Buffer length:', buffer.length);
          console.error('Buffer preview (first 500 chars):', buffer.substring(0, 500));
        }
        return { success: false, error };
      }
    }
  } catch (err) {
    const error = err instanceof Error ? err : new Error('Failed to parse streamed JSON');
    // Only log error if it actually looked like JSON
    if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
      console.error('Failed to parse streamed JSON:', error, buffer);
    }
    return { success: false, error };
  }
}
