/**
 * Keeps what a page shows (a chosen tab, typed text) for when the reader comes back with Back or Forward. Opening the
 * page from the menu is a new visit, so it starts fresh. Kept in memory only, never stored.
 */
import { onDestroy } from "svelte";
import { currentVisitId } from "./history-spots.ts";

const kept = new Map<string, unknown>();

function keyFor(name: string): string {
  return `${currentVisitId()}:${name}`;
}

/** What `keepForBack` kept under this name on this visit, or undefined on a new visit. */
export function keptForBack<T>(name: string): T | undefined {
  return kept.get(keyFor(name)) as T | undefined;
}

/** Call while the component is set up. `capture` runs as the reader leaves the page. */
export function keepForBack<T>(name: string, capture: () => T): void {
  // The visit has already changed by the time the component goes away.
  const key = keyFor(name);
  onDestroy(() => kept.set(key, capture()));
}
