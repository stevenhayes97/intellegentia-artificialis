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

/** The day's five words to learn. */
export const DAILY_VOCABULARY_HREF = "#daily-vocabulary";

/** Whether a click on a link opens it in this tab. With a modifier key, browsers open a new tab or window, or download. */
export function opensInThisTab(event: Pick<MouseEvent, "metaKey" | "ctrlKey" | "shiftKey" | "altKey">): boolean {
  return !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey);
}
