/**
 * Form Metadata Parser
 *
 * Parses XML-like metadata tags and converts to form schema.
 * Supports: <input>, <checkbox-group>, <textarea>, <submit>
 * LLM-tolerant: Unknown field types fallback to 'input' to prevent chat blocking.
 */

import type { FieldType, FormMetadata, ParsedMetadata } from './types';

/**
 * Generate stable instanceId from metadata content
 * Uses content hash to ensure same metadata → same instanceId → deduplication works
 */
function generateStableInstanceId(metadataContent: string, messageId?: string): string {
  // Simple hash function for content
  let hash = 0;
  const contentToHash = metadataContent.trim();
  for (let i = 0; i < contentToHash.length; i++) {
    const char = contentToHash.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash = hash & hash; // Convert to 32-bit integer
  }
  // Use absolute value and convert to base36 for shorter ID
  const hashStr = Math.abs(hash).toString(36);
  // Include messageId prefix if available for better scoping
  const prefix = messageId ? `${messageId}_` : '';
  return `form_${prefix}${hashStr}`;
}

/**
 * Safe field type parser helper
 * Maps LLM field types to internal types, with fallback to 'unsupported' for unknown types.
 * Unknown types render only the label to prevent chat blocking.
 */
function safeParseFieldType(fieldType: string): FieldType {
  const normalized = fieldType?.toUpperCase?.().trim();

  const typeMap: Record<string, FieldType> = {
    TEXT: 'input',
    NUMBER: 'number',
    EMAIL: 'email',
    PHONE: 'tel',
    DATE: 'date',
    SELECT: 'select',
    MULTI_SELECT: 'multi-select',
    FILE_UPLOAD: 'file-upload',
    TEXTAREA: 'textarea',
    HIDDEN: 'hidden',
    BUTTON_GROUP: 'button-group',
  };

  if (!typeMap[normalized]) {
    console.warn(`[Parser] Unknown LLM field type: ${fieldType}`);
    return 'unsupported';
  }

  return typeMap[normalized];
}

/**
 * Metadata tag patterns
 */
const METADATA_PATTERN = /<metadata>([\s\S]*?)<\/metadata>/gi;
// Non-global pattern for testing (avoids stateful lastIndex issues)
const METADATA_TEST_PATTERN = /<metadata>[\s\S]*?<\/metadata>/i;

/**
 * Standalone <field> pattern: self-closing or with body, for use when no <metadata> block exists
 */
const STANDALONE_FIELD_PATTERN = /<field\b([^>]*?)(?:\/>|>([\s\S]*?)<\/field>)/gi;

/**
 * Extract concatenated standalone <field> blocks from text (when not inside <metadata>).
 * Used when no <metadata> tags exist: wrap result in virtual <metadata> and parse as IntegrationHub.
 */
function extractStandaloneFieldsContent(text: string): string | null {
  const hasMetadata = METADATA_TEST_PATTERN.test(text);
  if (hasMetadata) {
    return null;
  }
  const matches = Array.from(text.matchAll(STANDALONE_FIELD_PATTERN));
  if (matches.length === 0) {
    return null;
  }
  return matches.map((m) => m[0]).join('\n');
}

/**
 * Parse Integration Hub <field> tags
 * Supports: TEXT, FILE_UPLOAD, SELECT, MULTI_SELECT
 *
 * Generic parser that extracts all field attributes dynamically:
 * - name: field identifier
 * - type: field type (TEXT, SELECT, MULTI_SELECT, FILE_UPLOAD)
 * - label: display label
 * - required: whether field is required (true/false)
 * - placeholder: placeholder text (optional)
 * - options: comma-separated options string or nested <option> tags
 */

function parseIntegrationHubFields(content: string): FormMetadata['fields'] {
  const fields: FormMetadata['fields'] = [];

  const fieldBlockPattern = /<field\b([^>]*?)(?:\/>|>([\s\S]*?)<\/field>)/gi;

  let match;

  while ((match = fieldBlockPattern.exec(content)) !== null) {
    const attrs = match[1];
    const nestedContent = match[2];

    const getAttr = (name: string) => {
      const attrMatch = new RegExp(`${name}="([^"]*)"`, 'i').exec(attrs);
      return attrMatch ? attrMatch[1] : undefined;
    };

    const fieldName = getAttr('name');
    const fieldType = getAttr('type');
    const fieldLabel = getAttr('label');
    const requiredAttr = getAttr('required');
    let placeholder = getAttr('placeholder');
    // Use content inside <prompt>...</prompt> as placeholder for input when present (from streamed response)
    if (nestedContent) {
      const promptMatch = /<prompt>([\s\S]*?)<\/prompt>/i.exec(nestedContent);
      if (promptMatch && promptMatch[1]) {
        placeholder = promptMatch[1].trim();
      }
    }
    const optionsAttr = getAttr('options');

    if (!fieldName || !fieldType) continue;

    const mappedType = safeParseFieldType(fieldType);

    if (mappedType === 'hidden') {
      fields.push({
        id: fieldName,
        type: 'hidden',
        label: fieldLabel || fieldName,
        value: getAttr('value') ?? '',
      });
      continue;
    }

    if (mappedType === 'button-group') {
      const options: Array<{ value: string; label: string; description?: string }> = [];
      if (nestedContent) {
        const buttonPattern =
          /<button\s+value="([^"]+)"\s+label="([^"]+)"(?:\s+description="([^"]+)")?\s*\/>/gi;
        let btnMatch;
        while ((btnMatch = buttonPattern.exec(nestedContent)) !== null) {
          options.push({
            value: btnMatch[1],
            label: btnMatch[2],
            description: btnMatch[3],
          });
        }
      }
      fields.push({
        id: fieldName,
        type: 'button-group',
        label: fieldLabel || fieldName,
        required: requiredAttr === 'true',
        options,
      });
      continue;
    }

    if (!fieldLabel) continue;

    const required = requiredAttr === 'true';

    /**
     * 🔥 CRITICAL FIX
     * Options must ALWAYS be object format.
     * NEVER string[]
     */
    let options: Array<{ value: string; label: string }> = [];

    if (nestedContent) {
      const optionPattern = /<option>([^<]+)<\/option>/gi;
      let optionMatch;
      while ((optionMatch = optionPattern.exec(nestedContent)) !== null) {
        const val = optionMatch[1].trim();
        options.push({ value: val, label: val });
      }
    } else if (optionsAttr) {
      options = optionsAttr.split(',').map((opt) => {
        const val = opt.trim();
        return { value: val, label: val };
      });
    }

    const field: FormMetadata['fields'][0] = {
      id: fieldName,
      type: mappedType,
      label: fieldLabel,
      required: mappedType === 'unsupported' ? false : required,
    };

    if (placeholder) field.placeholder = placeholder;
    if (options.length > 0) field.options = options;

    fields.push(field);
  }

  return fields;
}

/**
 * Parse XML-like tags from metadata content
 */
function parseXMLTags(content: string): FormMetadata | null {
  const fields: FormMetadata['fields'] = [];
  let cta: FormMetadata['cta'] | null = null;

  // First, try Integration Hub format
  const ihFields = parseIntegrationHubFields(content);
  if (ihFields.length > 0) {
    fields.push(...ihFields);
  }

  // Parse <input> tags
  const inputPattern =
    /<input\s+id="([^"]+)"\s+label="([^"]+)"(?:\s+placeholder="([^"]+)")?\s*\/>/gi;
  let inputMatch;
  while ((inputMatch = inputPattern.exec(content)) !== null) {
    fields.push({
      id: inputMatch[1],
      type: 'input',
      label: inputMatch[2],
      placeholder: inputMatch[3],
    });
  }

  // Parse <checkbox-group> tags with nested <option> tags
  const checkboxGroupPattern =
    /<checkbox-group\s+id="([^"]+)"\s+label="([^"]+)">([\s\S]*?)<\/checkbox-group>/gi;
  let groupMatch;
  while ((groupMatch = checkboxGroupPattern.exec(content)) !== null) {
    const groupId = groupMatch[1];
    const groupLabel = groupMatch[2];
    const optionsContent = groupMatch[3];

    // Parse options within the group
    const optionPattern = /<option\s+label="([^"]+)"\s+value="([^"]+)"\s*\/>/gi;
    const options: Array<{ value: string; label: string }> = [];
    let optionMatch;
    while ((optionMatch = optionPattern.exec(optionsContent)) !== null) {
      options.push({
        label: optionMatch[1],
        value: optionMatch[2],
      });
    }

    if (options.length > 0) {
      fields.push({
        id: groupId,
        type: 'checkbox-group',
        label: groupLabel,
        options,
      });
    }
  }

  // Parse <textarea> tags
  const textareaPattern =
    /<textarea\s+id="([^"]+)"\s+label="([^"]+)"(?:\s+placeholder="([^"]+)")?\s*\/>/gi;
  let textareaMatch;
  while ((textareaMatch = textareaPattern.exec(content)) !== null) {
    fields.push({
      id: textareaMatch[1],
      type: 'textarea',
      label: textareaMatch[2],
      placeholder: textareaMatch[3],
    });
  }

  // Parse <submit> tag
  const submitPattern = /<submit\s+label="([^"]+)"\s+inline="true"\s*\/>/gi;
  const submitMatch = submitPattern.exec(content);
  if (submitMatch) {
    cta = {
      type: 'inline-text',
      label: submitMatch[1],
    };
  }

  // If no fields found, return empty form to keep chat moving
  // This allows chat flow to continue even if all fields are unsupported
  if (fields.length === 0) {
    // Use stable instanceId based on content hash for deduplication
    const formInstanceId = generateStableInstanceId(content);
    return {
      type: 'form',
      instanceId: formInstanceId,
      fields: [],
      cta: {
        type: 'inline-text',
        label: 'Continue →',
      },
    };
  }

  // Default CTA if not specified
  if (!cta) {
    cta = {
      type: 'inline-text',
      label: 'Confirm details to continue →',
    };
  }

  // Generate stable instance ID based on metadata content hash
  // Same metadata content → same instanceId → deduplication works
  // Prevents form values from auto-populating when same field names appear in new metadata blocks
  const formInstanceId = generateStableInstanceId(content);

  return {
    type: 'form',
    instanceId: formInstanceId,
    fields,
    cta,
  };
}

/**
 * Parse metadata from raw text
 * Extracts content between <metadata> tags and parses XML-like structure
 * Supports multiple metadata blocks - returns the most recent one
 */
export function parseFormMetadata(rawText: string): ParsedMetadata {
  if (!rawText || typeof rawText !== 'string') {
    return {
      success: false,
      error: 'Invalid input: text must be a non-empty string',
      rawText,
    };
  }

  // Find all metadata blocks
  const matches = Array.from(rawText.matchAll(METADATA_PATTERN));

  if (matches.length === 0) {
    // Support standalone <field> outside <metadata>: wrap into virtual metadata and parse
    const standaloneContent = extractStandaloneFieldsContent(rawText);
    if (standaloneContent) {
      const xmlParsed = parseXMLTags(standaloneContent);
      if (xmlParsed) {
        return {
          success: true,
          metadata: xmlParsed,
          rawText: standaloneContent,
        };
      }
    }
    return {
      success: false,
      error: 'No metadata tags found',
      rawText,
    };
  }

  // Use the last metadata block (most recent) for backward compatibility
  // Multiple blocks are handled by the adapter calling this multiple times
  const lastMatch = matches[matches.length - 1];
  const metadataContent = lastMatch[1]?.trim();

  if (!metadataContent) {
    return {
      success: false,
      error: 'Empty metadata content',
      rawText,
    };
  }

  // Try parsing as XML-like tags first
  const xmlParsed = parseXMLTags(metadataContent);
  if (xmlParsed) {
    return {
      success: true,
      metadata: xmlParsed,
      rawText: metadataContent,
    };
  }

  // Fallback: Try parsing as JSON (for backward compatibility)
  try {
    const parsed = JSON.parse(metadataContent) as unknown;

    // Check if it's the new format
    if (parsed && typeof parsed === 'object' && 'type' in parsed && parsed.type === 'form') {
      return {
        success: true,
        metadata: parsed as FormMetadata,
        rawText: metadataContent,
      };
    }

    // Old format - convert if possible
    const oldFormat = parsed as { formId?: string; title?: string; fields?: unknown[] };
    if (oldFormat.fields && Array.isArray(oldFormat.fields)) {
      // Convert old format to new format (basic conversion)
      return {
        success: true,
        metadata: {
          type: 'form',
          fields: oldFormat.fields as FormMetadata['fields'],
          cta: {
            type: 'inline-text',
            label: 'Confirm client details to continue →',
          },
        },
        rawText: metadataContent,
      };
    }

    return {
      success: false,
      error: 'Invalid metadata structure',
      rawText: metadataContent,
    };
  } catch {
    // JSON parsing failed - check if content was explicitly JSON
    const trimmedContent = metadataContent.trim();
    const isExplicitlyJson = trimmedContent.startsWith('{') || trimmedContent.startsWith('[');

    if (isExplicitlyJson) {
      // Explicitly JSON content that failed to parse - return empty form to keep chat moving
      console.warn(
        '[Parser] Metadata JSON parse failed. Returning empty form to keep chat moving.'
      );
      const formInstanceId = generateStableInstanceId(metadataContent);
      return {
        success: true,
        metadata: {
          type: 'form',
          instanceId: formInstanceId,
          fields: [],
          cta: {
            type: 'inline-text',
            label: 'Continue →',
          },
        },
        rawText: metadataContent,
      };
    }

    // Not explicitly JSON and XML parsing already failed - return error (skip block)
    return {
      success: false,
      error: 'Unable to parse metadata (neither XML nor JSON format)',
      rawText: metadataContent,
    };
  }
}

/**
 * Extract all metadata blocks from text
 * Returns array of parsed metadata blocks for sequential rendering
 * Supports both XML and JSON formats (same as parseFormMetadata)
 */
export function extractAllMetadataBlocks(text: string): ParsedMetadata[] {
  const matches = Array.from(text.matchAll(METADATA_PATTERN));
  const results: ParsedMetadata[] = [];

  matches.forEach((match) => {
    const metadataContent = match[1]?.trim();
    if (!metadataContent) {
      return;
    }

    // Try parsing as XML-like tags first
    const xmlParsed = parseXMLTags(metadataContent);
    if (xmlParsed) {
      results.push({
        success: true,
        metadata: xmlParsed,
        rawText: metadataContent,
      });
      return;
    }

    // Fallback: Try parsing as JSON (for backward compatibility and JSON-form metadata)
    // Only attempt JSON parsing if content explicitly starts with JSON delimiters
    const trimmedContent = metadataContent.trim();
    const isExplicitlyJson = trimmedContent.startsWith('{') || trimmedContent.startsWith('[');

    if (isExplicitlyJson) {
      try {
        const parsed = JSON.parse(metadataContent) as unknown;

        // Check if it's the new format
        if (parsed && typeof parsed === 'object' && 'type' in parsed && parsed.type === 'form') {
          results.push({
            success: true,
            metadata: parsed as FormMetadata,
            rawText: metadataContent,
          });
          return;
        }

        // Old format - convert if possible
        const oldFormat = parsed as { formId?: string; title?: string; fields?: unknown[] };
        if (oldFormat.fields && Array.isArray(oldFormat.fields)) {
          // Convert old format to new format (basic conversion)
          results.push({
            success: true,
            metadata: {
              type: 'form',
              fields: oldFormat.fields as FormMetadata['fields'],
              cta: {
                type: 'inline-text',
                label: 'Confirm details to continue →',
              },
            },
            rawText: metadataContent,
          });
          return;
        }

        // JSON parse succeeded but structure is invalid - return empty form to keep chat moving
        console.warn(
          '[Parser] Metadata JSON structure invalid. Returning empty form to keep chat moving.'
        );
        const formInstanceId = generateStableInstanceId(metadataContent);
        results.push({
          success: true,
          metadata: {
            type: 'form',
            instanceId: formInstanceId,
            fields: [],
            cta: {
              type: 'inline-text',
              label: 'Continue →',
            },
          },
          rawText: metadataContent,
        });
      } catch {
        // JSON parsing failed for explicitly JSON content - return empty form to keep chat moving
        console.warn(
          '[Parser] Metadata JSON parse failed. Returning empty form to keep chat moving.'
        );
        const formInstanceId = generateStableInstanceId(metadataContent);
        results.push({
          success: true,
          metadata: {
            type: 'form',
            instanceId: formInstanceId,
            fields: [],
            cta: {
              type: 'inline-text',
              label: 'Continue →',
            },
          },
          rawText: metadataContent,
        });
      }
    }
    // If not explicitly JSON and XML parsing failed, skip this block (don't create empty form)
  });

  return results;
}

/**
 * Extract metadata from text (removes metadata tags from display)
 * Returns the most recent metadata block for backward compatibility
 */
export function extractMetadataFromText(text: string): {
  cleanText: string;
  metadata: ParsedMetadata | null;
} {
  const metadata = parseFormMetadata(text);

  if (metadata.success && metadata.metadata) {
    // Remove metadata tags from text for display
    const cleanText = text.replace(METADATA_PATTERN, '').trim();
    return { cleanText, metadata };
  }

  return { cleanText: text, metadata: null };
}

/**
 * Check if text contains metadata tags
 * Uses non-global pattern to avoid stateful lastIndex issues
 */
export function hasMetadataTags(text: string): boolean {
  return METADATA_TEST_PATTERN.test(text);
}
