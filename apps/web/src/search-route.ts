import { searchHref, wordHref } from "./page-links.ts";
import { clearSearchReturn } from "./search-return.ts";

/** When full search returns one row, skip the results table and open word detail. */
export function hashForSingleSearchMatch(matches: readonly { key: string }[]): string | null {
  if (matches.length !== 1) return null;
  return wordHref(matches[0].key);
}

export function replaceLocationHash(hash: string): void {
  location.replace(`${location.pathname}${location.search}${hash}`);
}

/** For the results page: the word takes its place, or Back would only return here and open the word again. */
export function navigateIfSingleSearchMatch(matches: readonly { key: string }[]): boolean {
  const hash = hashForSingleSearchMatch(matches);
  if (!hash) return false;
  clearSearchReturn();
  replaceLocationHash(hash);
  return true;
}

/**
 * Submit a dictionary search from any page: open the entry directly when there is exactly one match,
 * otherwise go to the results page. Queries shorter than two letters go straight to the results page,
 * which explains the minimum.
 */
export async function submitDictionarySearch(
  query: string,
  lookup: (trimmed: string) => Promise<{ matches: readonly { key: string }[] }>,
): Promise<void> {
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  const trimmed = query.trim();
  if (trimmed.length >= 2) {
    try {
      const result = await lookup(trimmed);
      const onlyMatch = hashForSingleSearchMatch(result.matches);
      if (onlyMatch) {
        clearSearchReturn();
        location.hash = onlyMatch;
        return;
      }
    } catch {
      /* fall through to results page */
    }
  }
  location.hash = searchHref(trimmed);
}
