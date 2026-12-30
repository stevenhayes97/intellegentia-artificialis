<script lang="ts">
  import { onMount, tick, untrack, type Component } from "svelte";
  import Home from "./Home.svelte";
  import { enterVisit, returnToSpot, trackSpots } from "./history-spots";
  import { formatRomanNumeral } from "./roman";
  import { clearWorkingSearchOptions } from "./search-language";
  import { clearSearchReturn, consumeSearchReturnPending } from "./search-return";

  type Screen =
    | "home"
    | "dictionary"
    | "declensions"
    | "conjugations"
    | "grammar"
    | "sentences"
    | "flashcards"
    | "translate"
    | "prayers"
    | "history"
    | "word"
    | "search"
    | "about";

  function decodeQuery(value: string): string {
    try {
      return decodeURIComponent(value);
    } catch {
      return value;
    }
  }

  /** Every fixed address, older spellings included. readRoute has those that carry more: page-links.ts builds them. */
  const SCREEN_BY_HASH = new Map<string, Screen>([
    ["dictionary", "dictionary"],
    ["declensions", "declensions"],
    ["declinations", "declensions"],
    ["conjugations", "conjugations"],
    ["conjugation", "conjugations"],
    ["grammar", "grammar"],
    ["sentences", "sentences"],
    ["tutor", "sentences"],
    ["flashcards", "flashcards"],
    ["translate", "translate"],
    ["prayers", "prayers"],
    ["common-prayers", "prayers"],
    ["history", "history"],
    ["about", "about"],
  ]);
  const DEFAULT_WORD = "puella";

  function readRoute(): { screen: Screen; query: string } {
    const hash = location.hash.replace(/^#/, "");
    if (hash === "word") return { screen: "word", query: DEFAULT_WORD };
    if (hash.startsWith("word/"))
      return { screen: "word", query: decodeQuery(hash.slice("word/".length)) || DEFAULT_WORD };
    if (hash.startsWith("search/")) return { screen: "search", query: decodeQuery(hash.slice("search/".length)) };
    // The Grammar page reads the tab from the address itself.
    if (hash.startsWith("grammar/")) return { screen: "grammar", query: "" };
    return { screen: SCREEN_BY_HASH.get(hash) ?? "home", query: "" };
  }

  enterVisit();
  const initialRoute = readRoute();
  if (initialRoute.screen === "word") clearSearchReturn();
  let screen = $state<Screen>(initialRoute.screen);
  let searchQuery = $state(initialRoute.query);
  let menuOpen = $state(false);
  let menuButton = $state<HTMLButtonElement>();
  let bar = $state<HTMLElement>();

  const NAV_LINKS: readonly { hash: string; label: string; screens: readonly Screen[] }[] = [
    { hash: "dictionary", label: "Dictionary", screens: ["dictionary", "search", "word"] },
    { hash: "declensions", label: "Declensions", screens: ["declensions"] },
    { hash: "conjugations", label: "Conjugations", screens: ["conjugations"] },
    { hash: "grammar", label: "Grammar", screens: ["grammar"] },
    { hash: "sentences", label: "Sentences", screens: ["sentences"] },
    { hash: "flashcards", label: "Flashcards", screens: ["flashcards"] },
    { hash: "translate", label: "Translate", screens: ["translate"] },
    { hash: "prayers", label: "Prayers", screens: ["prayers"] },
    { hash: "history", label: "History", screens: ["history"] },
    { hash: "about", label: "About", screens: ["about"] },
  ];

  /**
   * Every page but Home is its own chunk, fetched the first time it is opened (or when its nav link
   * is hovered or focused), so the first visit downloads only Home and the shell.
   */
  type PageModule = { default: Component<any> };
  const PAGE_LOADERS: Record<Exclude<Screen, "home">, () => Promise<PageModule>> = {
    dictionary: () => import("./Dictionary.svelte"),
    declensions: () => import("./Declensions.svelte"),
    conjugations: () => import("./Conjugations.svelte"),
    grammar: () => import("./Grammar.svelte"),
    sentences: () => import("./Tutor.svelte"),
    flashcards: () => import("./Flashcards.svelte"),
    translate: () => import("./Translate.svelte"),
    prayers: () => import("./Prayers.svelte"),
    history: () => import("./History.svelte"),
    word: () => import("./WordDetail.svelte"),
    search: () => import("./SearchResults.svelte"),
    about: () => import("./About.svelte"),
  };

  /** Pages already fetched, so going back to one renders it at once. */
  let loadedPages = $state<Partial<Record<Screen, Component<any>>>>({});
  let pageLoadFailed = $state(false);
  const RELOAD_KEY = "page-chunk-reload";

  /** sessionStorage can throw (storage disabled, some private modes); treat that as "not yet reloaded". */
  function reloadFlag(action: "get" | "set" | "clear"): boolean {
    try {
      if (action === "get") return sessionStorage.getItem(RELOAD_KEY) !== null;
      if (action === "set") sessionStorage.setItem(RELOAD_KEY, "1");
      else sessionStorage.removeItem(RELOAD_KEY);
      return true;
    } catch {
      return false;
    }
  }

  function preloadPage(target: Screen) {
    if (target === "home" || loadedPages[target]) return;
    PAGE_LOADERS[target]().then(
      (module) => {
        loadedPages[target] = module.default;
        reloadFlag("clear");
      },
      () => {
        // Usually a deploy replaced the chunk names this tab knows; a fresh copy of the page has the
        // new ones. Reload once per tab session, so a real network failure cannot loop.
        if (screen !== target) return;
        // Without storage there is no way to remember the reload, so show the message instead of looping.
        if (!reloadFlag("get") && reloadFlag("set")) {
          location.reload();
        } else {
          pageLoadFailed = true;
        }
      },
    );
  }

  $effect(() => {
    const target = screen;
    untrack(() => {
      pageLoadFailed = false;
      preloadPage(target);
    });
  });

  const Page = $derived(screen === "home" ? undefined : loadedPages[screen]);

  /** Shown beside the column icon on narrow screens, where the links fold into the menu. */
  const currentSection = $derived(NAV_LINKS.find((link) => link.screens.includes(screen))?.label ?? "");

  function onWindowKeydown(event: KeyboardEvent) {
    if (event.key !== "Escape" || !menuOpen) return;
    menuOpen = false;
    menuButton?.focus();
  }

  function onWindowPointerdown(event: PointerEvent) {
    if (!menuOpen) return;
    if (event.target instanceof Node && bar?.contains(event.target)) return;
    menuOpen = false;
  }

  $effect(() => {
    const titles: Record<Exclude<Screen, "word">, string> = {
      home: "Home",
      dictionary: "Dictionary",
      declensions: "Declensions",
      conjugations: "Conjugations",
      grammar: "Grammar",
      sentences: "Sentences",
      flashcards: "Flashcards",
      translate: "Translate",
      prayers: "Common prayers",
      history: "History",
      search: "Results",
      about: "About",
    };
    document.title = screen === "word" ? searchQuery || "Word" : titles[screen];
  });

  async function onHashChange() {
    enterVisit();
    const route = readRoute();
    // Unsaved advanced search choices last only while moving between results and word pages.
    if (route.screen !== "search" && route.screen !== "word") clearWorkingSearchOptions();
    if (route.screen === "word") {
      if (!consumeSearchReturnPending()) clearSearchReturn();
    } else {
      clearSearchReturn();
    }
    screen = route.screen;
    searchQuery = route.query;
    menuOpen = false;
    await tick();
    returnToSpot();
  }

  onMount(() => {
    const stopTracking = trackSpots();
    window.addEventListener("hashchange", onHashChange);
    // The bar is pinned, so in-page jumps (scrollIntoView, anchors) must stop below it.
    const root = document.documentElement;
    const measure = () => root.style.setProperty("--bar-height", `${bar?.offsetHeight ?? 0}px`);
    measure();
    const observer = new ResizeObserver(measure);
    if (bar) observer.observe(bar);
    return () => {
      stopTracking();
      window.removeEventListener("hashchange", onHashChange);
      observer.disconnect();
    };
  });
</script>

<svelte:window onkeydown={onWindowKeydown} onpointerdown={onWindowPointerdown} />

<div class="shell">
  <header class="bar" bind:this={bar}>
    <nav aria-label="Pages">
      <a href="/#" class="nav-home" aria-label="Home" aria-current={screen === "home" ? "page" : undefined}>
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          width="24"
          height="24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linecap="round"
          stroke-linejoin="round"
          role="img"
          aria-labelledby="pillar-home-title"
        >
          <title id="pillar-home-title">Home</title>
          <!-- Abacus (top slab) -->
          <path d="M4 3h16v2H4z" />
          <!-- Ionic volutes -->
          <circle cx="6.5" cy="6.5" r="1.5" />
          <circle cx="17.5" cy="6.5" r="1.5" />
          <circle cx="6.5" cy="6.5" r="0.35" fill="currentColor" stroke="none" />
          <circle cx="17.5" cy="6.5" r="0.35" fill="currentColor" stroke="none" />
          <!-- Echinus -->
          <path d="M8 7.5c1.5 1 6.5 1 8 0" />
          <!-- Astragal (neck ring) -->
          <path d="M7.5 9.5h9" />
          <!-- Shaft -->
          <path d="M8 9.5v8M16 9.5v8" />
          <!-- Fluting -->
          <path d="M10.75 11.5v4.5M13.25 11.5v4.5" />
          <!-- Base -->
          <path d="M7 17.5h10" />
          <path d="M5 19h14v2H5z" />
        </svg>
      </a>
      <span class="section" aria-hidden="true">{currentSection}</span>
      <button
        type="button"
        class="menu-toggle"
        aria-expanded={menuOpen}
        aria-controls="nav-links"
        bind:this={menuButton}
        onclick={() => (menuOpen = !menuOpen)}
      >
        <span>{menuOpen ? "Close" : "Menu"}</span>
        <svg class="menu-glyph" viewBox="0 0 12 8" width="12" height="8" aria-hidden="true">
          <path d="M1 1.5 6 6.5 11 1.5" />
        </svg>
      </button>
      <ol id="nav-links" class="links" class:open={menuOpen}>
        {#each NAV_LINKS as link, index (link.hash)}
          <li>
            <a
              href={`#${link.hash}`}
              aria-current={link.screens.includes(screen) ? "page" : undefined}
              onclick={() => (menuOpen = false)}
              onpointerenter={() => preloadPage(link.screens[0])}
              onfocus={() => preloadPage(link.screens[0])}
            >
              <span class="ordinal numeral" aria-hidden="true">{formatRomanNumeral(index + 1)}</span>
              {link.label}
            </a>
          </li>
        {/each}
      </ol>
    </nav>
  </header>

  {#if screen === "home"}
    <Home />
  {:else if Page}
    {#if screen === "word"}
      <Page wordKey={searchQuery} />
    {:else if screen === "search"}
      <Page query={searchQuery} />
    {:else}
      <Page />
    {/if}
  {:else if pageLoadFailed}
    <main class="load-failed">
      <p role="alert">This page could not load. Check your connection, then try again.</p>
      <button
        type="button"
        onclick={() => {
          reloadFlag("clear");
          location.reload();
        }}
      >
        Try again
      </button>
    </main>
  {/if}
</div>

<style>
  .load-failed {
    max-width: 32rem;
    margin: 4rem auto;
    padding: 0 1.25rem;
    text-align: center;
  }

  .load-failed button {
    font: inherit;
  }

  .shell {
    overflow-anchor: none;
  }

  /* Pinned to the top while the page scrolls. */
  .bar {
    position: sticky;
    top: 0;
    z-index: 10;
    display: flex;
    justify-content: center;
    padding: 0.85rem 1.25rem 0.7rem;
    border-bottom: 3px double var(--line);
    background: var(--paper);
  }

  /* On a pull-down (iOS rubber band) the page slides down under the fixed photos;
     paper above the bar keeps that gap plain instead of showing the photo. */
  .bar::before {
    content: "";
    position: absolute;
    right: 0;
    bottom: 100%;
    left: 0;
    height: 100vh;
    background: var(--paper);
    pointer-events: none;
  }

  nav {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 2.25rem;
    font-family: var(--display);
    font-size: 0.85rem;
    letter-spacing: 0.12em;
  }

  .links {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.5rem 2.25rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  a {
    padding-bottom: 0.1rem;
    border-bottom: 1px solid transparent;
    color: var(--accent);
    text-decoration: none;
  }

  a:hover {
    color: var(--ink);
  }

  a[aria-current="page"] {
    color: var(--ink);
    border-bottom-color: var(--ink);
  }

  a:focus-visible,
  .menu-toggle:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }

  /* Icon link: avoid underlining the column graphic like a text tab */
  a.nav-home {
    display: flex;
    align-items: center;
    align-self: center;
    padding-bottom: 0;
    border-bottom: none;
  }

  a.nav-home:hover {
    border-bottom: none;
  }

  /* Only the folded menu (narrow screens) numbers its entries and has a toggle. */
  .ordinal,
  .section,
  .menu-toggle {
    display: none;
  }

  /* Ten links need about 1300px at full spacing; tighter spacing keeps them on one line down to about 1170px. */
  @media (max-width: 1320px) {
    nav,
    .links {
      column-gap: 1.4rem;
    }
  }

  @media (max-width: 940px) {
    .bar {
      padding: 0.6rem 1rem;
    }

    nav {
      flex: 1;
      justify-content: space-between;
      gap: 1rem;
    }

    .section {
      display: block;
      flex: 1;
      overflow: hidden;
      color: var(--muted);
      font-size: 0.8rem;
      letter-spacing: 0.16em;
      text-align: center;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .menu-toggle {
      display: inline-flex;
      align-items: center;
      gap: 0.45rem;
      min-height: 2.5rem;
      padding: 0 0.85rem;
      border: 1px solid var(--line);
      border-radius: var(--radius);
      background: var(--card);
      color: var(--accent);
      font: inherit;
      letter-spacing: inherit;
      cursor: pointer;
    }

    .menu-toggle[aria-expanded="true"] {
      border-color: var(--accent);
      color: var(--ink);
    }

    .menu-glyph {
      fill: none;
      stroke: currentColor;
      stroke-width: 1.4;
      stroke-linecap: round;
      stroke-linejoin: round;
      transition: transform 0.18s ease;
    }

    .menu-toggle[aria-expanded="true"] .menu-glyph {
      transform: rotate(180deg);
    }

    /* A table of contents that drops over the page instead of pushing it down. */
    .links {
      position: absolute;
      top: 100%;
      right: 0;
      left: 0;
      display: none;
      flex-direction: column;
      gap: 0;
      padding: 0.35rem 1.25rem 0.75rem;
      border-bottom: 3px double var(--line);
      background: var(--paper);
      box-shadow: var(--shadow);
      /* The bar is pinned, so a short screen scrolls the menu itself. */
      max-height: calc(100dvh - var(--bar-height, 4rem));
      overflow-y: auto;
      overscroll-behavior: contain;
    }

    .links.open {
      display: flex;
    }

    .links li + li {
      border-top: 1px solid var(--line);
    }

    .links a {
      display: flex;
      align-items: baseline;
      gap: 1rem;
      padding: 0.8rem 0.25rem;
      border-bottom: none;
      font-size: 0.95rem;
    }

    .links a[aria-current="page"] {
      color: var(--ink);
      background: linear-gradient(90deg, rgba(107, 58, 42, 0.08), transparent 70%);
    }

    .ordinal {
      display: inline-block;
      width: 2.6rem;
      color: var(--rule);
      font-size: 0.75rem;
      letter-spacing: 0.08em;
      text-align: right;
    }

    .links a[aria-current="page"] .ordinal {
      color: var(--accent);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .menu-glyph {
      transition: none;
    }
  }
</style>
