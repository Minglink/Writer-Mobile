export interface ManuscriptMatch {
  start: number;
  end: number;
}

export function manuscriptExcerpt(text: string, start: number, end: number) {
  let left = Math.max(0, start);
  let right = Math.min(end, text.length);
  if (left > 0 && /[\uDC00-\uDFFF]/u.test(text[left])) left--;
  if (right < text.length && /[\uDC00-\uDFFF]/u.test(text[right])) right++;
  return text.slice(left, right).replace(/\s+/gu, " ");
}

export function literalMatcher(query: string, matchCase: boolean) {
  return new RegExp(
    query.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&"),
    matchCase ? "gu" : "giu"
  );
}

export function findManuscriptMatches(
  text: string,
  query: string,
  matchCase: boolean
) {
  const matches: ManuscriptMatch[] = [];
  if (!query) return matches;
  const pattern = literalMatcher(query, matchCase);
  for (const match of text.matchAll(pattern)) {
    matches.push({ start: match.index, end: match.index + match[0].length });
  }
  return matches;
}

export function replaceManuscriptMatches(
  text: string,
  matches: ManuscriptMatch[],
  replacement: string
) {
  const parts: string[] = [];
  let cursor = 0;
  for (const { start, end } of matches) {
    parts.push(text.slice(cursor, start), replacement);
    cursor = end;
  }
  parts.push(text.slice(cursor));
  return parts.join("");
}
