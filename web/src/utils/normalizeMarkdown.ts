export const normalizeMarkdown = (text: string): string => {
  if (!text) return text;

  let formatted = text;

  /**
   * 🚀 NEW FIX — convert inline numbered sentences into real markdown list
   *
   * "and the choice matters: 1. Start ... 2. Design ..."
   * →
   * "and the choice matters:
   *
   * 1. Start ...
   * 2. Design ..."
   */
  formatted = formatted.replace(/:\s*(\d+)\.\s*/g, ':\n\n$1. ');

  formatted = formatted.replace(/(\d+)\.\s+(?=[A-Z])/g, '\n$1. ');

  /**
   * Fix numbered lists broken across lines
   */
  formatted = formatted.replace(/(\d+)\.\s*\n\s*/g, '$1. ');

  /**
   * Convert bullet symbol to markdown dash
   */
  formatted = formatted.replace(/•/g, '\n- ');

  /**
   * Ensure dash bullets start on new line
   */
  formatted = formatted.replace(/\s-\s/g, '\n- ');

  /**
   * Attach colon content to heading
   */
  formatted = formatted.replace(/\n:\s*/g, ':\n- ');

  /**
   * Force headings to break lines before lists
   */
  formatted = formatted.replace(/([a-zA-Z])\n- /g, '$1\n\n- ');

  /**
   * Fix mid-line broken headings
   */
  formatted = formatted.replace(/([a-z])\n([A-Z])/g, '$1\n\n$2');

  /**
   * Repair bold markers
   */
  formatted = formatted.replace(/\*\*\s*\n([\s\S]*?)\n\s*\*\*/g, '**$1**');
  formatted = formatted.replace(/\*{3,}/g, '**');

  /**
   * Normalize spacing
   */
  formatted = formatted.replace(/\n{3,}/g, '\n\n');

  return formatted.trim();
};
