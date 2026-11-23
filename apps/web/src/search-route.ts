import { clearSearchReturn } from "./search-return.ts";

/** When full search returns one row, skip the results table and open word detail. */
export function hashForSingleSearchMatch(matches: readonly { key: string }[]): string | null {
  if (matches.length !== 1) return null;
  return `#word/${encodeURIComponent(matches[0].key)}`;
}

export function replaceLocationHash(hash: string): void {
  location.replace(`${location.pathname}${location.search}${hash}`);
}

export function navigateIfSingleSearchMatch(matches: readonly { key: string }[]): boolean {
  const hash = hashForSingleSearchMatch(matches);
  if (!hash) return false;
  clearSearchReturn();
  replaceLocationHash(hash);
  return true;
}
