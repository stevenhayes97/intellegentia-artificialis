/** Addresses of pages inside the site. App.svelte's readRoute reads them back. */

/** A word's full definition page, by dictionary entry key. */
export function wordHref(entryKey: string): string {
  return `#word/${encodeURIComponent(entryKey)}`;
}

/** The dictionary's results page for a search. */
export function searchHref(query: string): string {
  return `#search/${encodeURIComponent(query)}`;
}

/** One tab of the Grammar page. */
export function grammarHref(sectionId: string): string {
  return `#grammar/${sectionId}`;
}
