import type { MaterialPage } from './types';

const PAGE_MARKER =
  /^\s*(?:---\s*PAGE(?:\s+(\d+))?\s*---|\[PAGE(?:\s+(\d+))?\]|PAGE\s+(\d+))\s*$/gim;

/**
 * Parses pasted/extracted text into pages without losing real page numbers.
 * Form-feed is the canonical text page break. Explicit "--- PAGE 7 ---",
 * "[PAGE 7]" or "PAGE 7" markers keep their number; unnumbered markers and
 * form-feeds advance one page at a time.
 */
export function parsePagesFromText(raw: string): MaterialPage[] {
  const text = raw.replace(/\r\n/g, '\n').trim();
  if (!text) return [];
  if (text.includes('\f')) {
    return text
      .split('\f')
      .map((part, index) => ({ page: index + 1, text: part.trim() }))
      .filter((page) => page.text.length > 0);
  }

  const pages: MaterialPage[] = [];
  let lastIndex = 0;
  let pageNumber = 1;
  for (const match of text.matchAll(PAGE_MARKER)) {
    const before = text.slice(lastIndex, match.index).trim();
    if (before) pages.push({ page: pageNumber, text: before });
    const captured = match[1] ?? match[2] ?? match[3];
    pageNumber = captured ? Number.parseInt(captured, 10) : pageNumber + 1;
    lastIndex = (match.index ?? 0) + match[0].length;
  }
  const tail = text.slice(lastIndex).trim();
  if (tail) pages.push({ page: pageNumber, text: tail });
  return pages;
}
