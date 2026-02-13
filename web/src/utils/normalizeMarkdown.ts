/**
 * Markdown Normalization Utility
 *
 * Repairs and normalizes AI-generated markdown text before rendering.
 * Handles malformed markdown from LLM streaming (broken bold markers, random newlines, etc.)
 *
 * Why this is needed:
 * - LLM streaming produces incomplete markdown tokens
 * - Mid-line breaks and malformed formatting are common
 * - UI must sanitize before ReactMarkdown can render correctly
 * - All AI chat products implement this normalization step
 */

/**
 * Normalizes markdown text by repairing broken formatting and improving readability.
 *
 * @param text - Raw text from AI response (may contain malformed markdown)
 * @returns Normalized markdown text ready for ReactMarkdown
 */
export const normalizeMarkdown = (text: string): string => {
    if (!text) return text;
  
    let formatted = text;
  
    // 1️⃣ Repair broken bold markers across lines
    // **\ntext\n** → **text**
    // Handles cases where LLM streams bold markers on separate lines
    formatted = formatted.replace(/\*\*\s*\n([\s\S]*?)\n\s*\*\*/g, '**$1**');
  
    // 2️⃣ Fix sentences ending with **
    // "journey:**" → "journey:\n\n**"
    // Ensures bold headings start on new lines after colons
    formatted = formatted.replace(/:\*\*/g, ':\n\n**');
  
    // 3️⃣ Remove duplicate bold closings
    // **** → ** (fixes malformed bold markers)
    formatted = formatted.replace(/\*{3,}/g, '**');
  
    // 4️⃣ Ensure bold blocks sit on separate lines
    // "text **bold** text" → "text\n\n**bold**\ntext"
    // Makes bold headings more prominent and readable
    formatted = formatted.replace(/\s\*\*(.*?)\*\*/g, '\n\n**$1**\n');
  
    // 5️⃣ Remove broken mid-line word wrapping
    // "word\nword" → "word word" (when both are lowercase, likely a broken line)
    // Preserves intentional line breaks (capital letters, etc.)
    formatted = formatted.replace(/([a-z])\n([a-z])/gi, '$1 $2');
  
    // 6️⃣ Convert double line breaks into paragraphs
    // Normalizes spacing (3+ newlines become 2)
    formatted = formatted.replace(/\n{2,}/g, '\n\n');
  
    // 7️⃣ Break long sentences into paragraphs
    // "Sentence. Sentence" → "Sentence.\n\nSentence"
    // Only breaks after periods followed by capital letters (likely new sentence)
    formatted = formatted.replace(/\. (?=[A-Z])/g, '.\n\n');
  
    return formatted.trim();
  };