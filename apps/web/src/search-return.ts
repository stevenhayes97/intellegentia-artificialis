import { searchHref } from "./page-links.ts";

const STORAGE_KEY = "dict-search-return";

/** True only after `markSearchReturn` on a results-table link; consumed on the next word route. */
let pendingFromResults = false;
let memoryReturn: string | null = null;

function storage(): Storage | null {
  try {
    return sessionStorage;
  } catch {
    return null;
  }
}

/** Remember the search query when opening a word from the results table. */
export function markSearchReturn(query: string): void {
  pendingFromResults = true;
  memoryReturn = query;
  try {
    storage()?.setItem(STORAGE_KEY, query);
  } catch {
    /* quota */
  }
}

export function readSearchReturn(): string | null {
  try {
    return storage()?.getItem(STORAGE_KEY) ?? memoryReturn;
  } catch {
    return memoryReturn;
  }
}

export function clearSearchReturn(): void {
  pendingFromResults = false;
  memoryReturn = null;
  try {
    storage()?.removeItem(STORAGE_KEY);
  } catch {
    /* quota */
  }
}

/** Call when the app routes to word detail; returns whether this navigation came from the results table. */
export function consumeSearchReturnPending(): boolean {
  if (!pendingFromResults) return false;
  pendingFromResults = false;
  return true;
}

export function searchReturnHash(): string | null {
  const query = readSearchReturn();
  if (query == null) return null;
  return searchHref(query);
}
