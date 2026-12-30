/**
 * Where the reader was on each page they visited, so Back and Forward return to the same spot. The browser cannot do
 * this itself, because most pages finish loading after it would have scrolled.
 *
 * Each visit in the browser's history gets a random id, kept in `history.state`. The spots stay in this tab's
 * sessionStorage, so they also survive a reload or a trip to another site.
 */

/** How far down the reader was: on the page, and in the page's own scrolling list if it has one (History). */
type Spot = { page: number; list: number };

const TOP: Spot = { page: 0, list: 0 };
const STORAGE_KEY = "history-spots";
/** Marks the element whose scrolling counts as `list`. */
const LIST_SELECTOR = "[data-remember-scroll]";
/** Keep the page in place this long after it reaches the spot, while the last parts of it load. */
const SETTLE_MS = 1000;
/** Give up on a spot the page never reaches, such as when a list has become shorter. */
const GIVE_UP_MS = 10_000;
/** The reader has taken over, so the page must stop moving under them. */
const READER_EVENTS = ["wheel", "touchstart", "pointerdown", "click", "keydown"] as const;

let spots: Record<string, Spot> = {};
let visitId = "";
let visitHash = "";
let spot = TOP;
/** True from arriving on a page until its spot is reached. Scrolling before that is the page loading, not the reader. */
let arriving = false;
let stopReturning: (() => void) | undefined;

function readStoredSpots(): Record<string, Spot> {
  try {
    return (JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "{}") as Record<string, Spot> | null) ?? {};
  } catch {
    return {};
  }
}

function storeSpots(): void {
  spots[visitId] = spot;
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(spots));
  } catch {
    /* Storage is off or full: Back still works until the page is reloaded. */
  }
}

function idInHistory(): string | undefined {
  const state = history.state as { visitId?: string } | null;
  return state?.visitId;
}

/** Identifies the current visit. Going back to a page restores its id; following a link to it makes a new one. */
export function currentVisitId(): string {
  return visitId;
}

/** Call when the address may have changed. Files the old visit's spot and looks up the new one's. */
export function enterVisit(): void {
  let id = idInHistory();
  if (!id) {
    // Clicking a link to the page already open replaces the visit without its id, but the reader has not moved.
    id = visitId && location.hash === visitHash ? visitId : Math.random().toString(36).slice(2);
    history.replaceState({ ...history.state, visitId: id }, "");
  }
  visitHash = location.hash;
  if (id === visitId) return;

  if (visitId) spots[visitId] = spot;
  else spots = readStoredSpots();
  visitId = id;
  spot = spots[id] ?? TOP;
  arriving = true;
}

/** Changes the address within a page, such as for a tab, without adding a step for Back. */
export function replaceAddress(hash: string): void {
  history.replaceState(history.state, "", hash);
  visitHash = location.hash;
}

function scrollList(): Element | null {
  return document.querySelector(LIST_SELECTOR);
}

/** Scrolls to the visit's spot (the top, for a new visit) as soon as enough of the page has loaded to reach it. */
export function returnToSpot(): void {
  stopReturning?.();
  const target = spot;
  const startedAt = performance.now();
  let reachedAt: number | undefined;
  const listeners = new AbortController();
  const stop = () => {
    listeners.abort();
    arriving = false;
  };
  stopReturning = stop;
  for (const type of READER_EVENTS) {
    window.addEventListener(type, stop, { capture: true, passive: true, signal: listeners.signal });
  }

  const step = () => {
    if (listeners.signal.aborted) return;
    window.scrollTo({ top: target.page, behavior: "instant" });
    const list = scrollList();
    if (list) list.scrollTop = target.list;

    const now = performance.now();
    const reached = Math.abs(window.scrollY - target.page) <= 1 && Math.abs((list?.scrollTop ?? 0) - target.list) <= 1;
    if (reached) reachedAt ??= now;
    if (now - (reachedAt ?? now) > SETTLE_MS || now - startedAt > GIVE_UP_MS) stop();
    else requestAnimationFrame(step);
  };
  step();
}

function onScroll(event: Event): void {
  if (arriving) return;
  if (event.target === document) spot = { ...spot, page: window.scrollY };
  else if (event.target instanceof Element && event.target.matches(LIST_SELECTOR)) {
    spot = { ...spot, list: event.target.scrollTop };
  }
}

/** Starts remembering spots, and returns to the current visit's spot after a reload. Returns a function to stop. */
export function trackSpots(): () => void {
  history.scrollRestoration = "manual";
  const listeners = new AbortController();
  const { signal } = listeners;
  document.addEventListener("scroll", onScroll, { capture: true, passive: true, signal });
  // Before hashchange, while `spot` still belongs to the page being left.
  window.addEventListener("popstate", enterVisit, { signal });
  window.addEventListener("pagehide", storeSpots, { signal });
  returnToSpot();
  return () => {
    stopReturning?.();
    listeners.abort();
  };
}
