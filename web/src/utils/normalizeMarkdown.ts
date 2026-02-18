export const normalizeMarkdown = (text: string): string => {
  if (!text) return text;

  let formatted = text;

  /**
   * ------------------------------------------------
   * 1️⃣ Convert bullets safely
   * ------------------------------------------------
   */
  formatted = formatted.replace(/•/g, '\n- ');

  /**
   * ------------------------------------------------
   * 2️⃣ Ensure numbered headings start on new line
   * Prevent: "requested: 1."
   * ------------------------------------------------
   */
  formatted = formatted.replace(/([^\n])\s(\d+\.\s)/g, '$1\n\n$2');

  /**
   * ------------------------------------------------
   * 3️⃣ Fix bullets appearing inline after numbers
   * ------------------------------------------------
   */
  formatted = formatted.replace(/(\d+\.)\s*-\s*/g, '$1\n- ');

  /**
   * ------------------------------------------------
   * 4️⃣ Normalize spacing
   * ------------------------------------------------
   */
  formatted = formatted.replace(/\n{3,}/g, '\n\n');

  return formatted.trim();
};
