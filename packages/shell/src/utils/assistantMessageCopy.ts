import type { ChatMessage, StepItem } from '../hooks/useSession';
import { extractMetadataFromText } from '../llm-form-engine/formMetadataParser';

function formatStepsForCopy(steps: StepItem[]): string {
  return steps
    .map((step) => {
      const lines = [
        `Step ${step['Step No.']}: ${step['Step Name']}`,
        step.Description,
        step['Pre-Requisite'] ? `Pre-requisite: ${step['Pre-Requisite']}` : null,
      ].filter(Boolean) as string[];
      return lines.join('\n');
    })
    .join('\n\n');
}

/**
 * Plain text for clipboard: prose only — no metadata XML, form schema, or raw JSON.
 * Matches visible assistant prose (text parts, legacy pre/post text, readable steps).
 */
export function getAssistantMessageCopyText(message: ChatMessage): string {
  const chunks: string[] = [];

  if (message.parts?.length) {
    for (const p of message.parts) {
      if (p.type === 'text' && p.value.trim()) {
        chunks.push(p.value.trim());
      }
    }
  } else {
    const pre = message.preMetadataText?.trim();
    const post = message.postMetadataText?.trim();
    if (pre) chunks.push(pre);
    if (post) chunks.push(post);
  }

  if (message.structuredData?.steps?.length) {
    chunks.push(formatStepsForCopy(message.structuredData.steps));
  }

  if (chunks.length > 0) {
    return chunks.join('\n\n').trim();
  }

  const { cleanText } = extractMetadataFromText(message.content ?? '');
  return cleanText.trim();
}
