export const normalizeMarkdown = (text: string): string => {
  if (!text) return text;

  let formatted = text;

  // Fix numbered lists broken across lines
  // "Are you looking for: 1.\nCode snippets" → "Are you looking for:\n\n1. Code snippets"
  formatted = formatted.replace(/:\s*(\d+)\.\s*\n\s*/g, ':\n\n$1. ');

  // Fix cases:
  // "1.\nHeading" → "1. Heading"
  formatted = formatted.replace(/(\d+)\.\s*\n\s*/g, '$1. ');

  /**
   * 1️⃣ Convert bullet symbol to markdown dash
   */
  formatted = formatted.replace(/•/g, '\n- ');

  /**
   * 2️⃣ Ensure dash bullets start on new line
   * "text - item" → "text\n- item"
   */
  formatted = formatted.replace(/\s-\s/g, '\n- ');

  /**
   * 3️⃣ Attach colon content to heading
   * "Assessment Phase\n: Inventory" → "Assessment Phase:\n- Inventory"
   */
  formatted = formatted.replace(/\n:\s*/g, ':\n- ');

  /**
   * 4️⃣ Force headings to break lines before lists
   */
  formatted = formatted.replace(/([a-zA-Z])\n- /g, '$1\n\n- ');

  /**
   * 5️⃣ Fix mid-line broken headings
   * "Angular to React migration\nat enterprise" →
   * "Angular to React migration\n\nat enterprise"
   */
  formatted = formatted.replace(/([a-z])\n([A-Z])/g, '$1\n\n$2');

  /**
   * 6️⃣ Repair bold markers
   */
  formatted = formatted.replace(/\*\*\s*\n([\s\S]*?)\n\s*\*\*/g, '**$1**');
  formatted = formatted.replace(/\*{3,}/g, '**');

  /**
   * 7️⃣ Normalize spacing
   */
  formatted = formatted.replace(/\n{3,}/g, '\n\n');

  return formatted.trim();
};
