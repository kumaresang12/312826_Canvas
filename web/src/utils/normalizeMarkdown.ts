export const normalizeMarkdown = (text: string): string => {
  if (!text) return text;

  let formatted = text;

  /**
   * ------------------------------------------------
   * 0️⃣ Remove standalone ``` (do not render) — avoids empty code block box on UI
   * ------------------------------------------------
   */
  formatted = formatted.replace(/^\s*```\s*$/gm, ''); // whole line only
  formatted = formatted.replace(/\s+```\s+/g, ' '); // inline: "...</metadata> ``` " -> remove ```
  formatted = formatted.replace(/\s*```\s*$/, ''); // trailing: "text ```" at end of content

  /**
   * ------------------------------------------------
   * 1️⃣ Normalize spacing
   * ------------------------------------------------
   */
  formatted = formatted.replace(/\n{3,}/g, '\n\n');

  return formatted.trim();
};
