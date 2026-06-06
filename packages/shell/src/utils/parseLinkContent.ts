import type { LinkItem } from "../hooks/sessionTypes";

/** Parse markdown link content like `[label](url)\n- [label2](url2)` into LinkItem[]. */
export function parseLinkContent(content: string): LinkItem[] {
  const items: LinkItem[] = [];
  let i = 0;

  while (i < content.length) {
    const labelStart = content.indexOf("[", i);
    if (labelStart === -1) break;

    const labelEnd = content.indexOf("]", labelStart + 1);
    if (labelEnd === -1) break;

    if (labelEnd + 1 >= content.length || content[labelEnd + 1] !== "(") {
      i = labelEnd + 1;
      continue;
    }

    const urlStart = labelEnd + 2;
    let parenCount = 1;
    let urlEnd = urlStart;

    while (urlEnd < content.length && parenCount > 0) {
      if (content[urlEnd] === "(") parenCount++;
      else if (content[urlEnd] === ")") parenCount--;
      if (parenCount > 0) urlEnd++;
    }

    if (parenCount === 0) {
      const label = content.substring(labelStart + 1, labelEnd).trim();
      const url = content.substring(urlStart, urlEnd).trim();
      if (label && url) {
        items.push({ label, url });
      }
      i = urlEnd + 1;
    } else {
      i = labelEnd + 1;
    }
  }

  return items;
}