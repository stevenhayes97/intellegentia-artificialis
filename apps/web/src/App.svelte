<script lang="ts">
  import { onMount } from "svelte";
  import About from "./About.svelte";
  import Conjugations from "./Conjugations.svelte";
  import Declensions from "./Declensions.svelte";
  import Dictionary from "./Dictionary.svelte";
  import Grammar from "./Grammar.svelte";
  import Home from "./Home.svelte";
  import Prayers from "./Prayers.svelte";
  import SearchResults from "./SearchResults.svelte";
  import Translate from "./Translate.svelte";
  import Tutor from "./Tutor.svelte";
  import WordDetail from "./WordDetail.svelte";
  import { clearWorkingSearchOptions } from "./search-language";
  import { clearSearchReturn, consumeSearchReturnPending } from "./search-return";

  type Screen =
    | "home"
    | "dictionary"
    | "declensions"
    | "conjugations"
    | "grammar"
    | "sentences"
    | "translate"
    | "prayers"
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

  function readRoute(): { screen: Screen; query: string } {
    const hash = location.hash.replace(/^#/, "");
    if (hash === "sentences" || hash === "tutor") return { screen: "sentences", query: "" };
    if (hash === "word") return { screen: "word", query: "puella" };
    if (hash.startsWith("word/")) return { screen: "word", query: decodeQuery(hash.slice("word/".length)) || "puella" };
    if (hash === "declensions" || hash === "declinations") return { screen: "declensions", query: "" };
    if (hash === "conjugations" || hash === "conjugation") return { screen: "conjugations", query: "" };
    if (hash === "grammar") return { screen: "grammar", query: "" };
    if (hash === "dictionary") return { screen: "dictionary", query: "" };
    if (hash.startsWith("search/")) return { screen: "search", query: decodeQuery(hash.slice("search/".length)) };
    if (hash === "translate") return { screen: "translate", query: "" };
    if (hash === "about") return { screen: "about", query: "" };
    if (hash === "prayers" || hash === "common-prayers") return { screen: "prayers", query: "" };
    return { screen: "home", query: "" };
  }

  const initialRoute = readRoute();
  if (initialRoute.screen === "word") clearSearchReturn();
  let screen = $state<Screen>(initialRoute.screen);
  let searchQuery = $state(initialRoute.query);

  $effect(() => {
    const titles: Record<Exclude<Screen, "word">, string> = {
      home: "Home",
      dictionary: "Dictionary",
      declensions: "Declensions",
      conjugations: "Conjugations",
      grammar: "Grammar",
      sentences: "Sentences",
      translate: "Translate",
      prayers: "Common prayers",
      search: "Results",
      about: "About",
    };
    document.title = screen === "word" ? searchQuery || "Word" : titles[screen];
  });

  function showTop() {
    window.scrollTo(0, 0);
  }

  function onHashChange() {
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
    showTop();
    requestAnimationFrame(() => showTop());
  }

  onMount(() => {
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  });
</script>

<div class="shell">
  <header class="bar">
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
      <a href="#dictionary" aria-current={screen === "dictionary" || screen === "search" ? "page" : undefined}>Dictionary</a>
      <a href="#declensions" aria-current={screen === "declensions" ? "page" : undefined}>Declensions</a>
      <a href="#conjugations" aria-current={screen === "conjugations" ? "page" : undefined}>Conjugations</a>
      <a href="#grammar" aria-current={screen === "grammar" ? "page" : undefined}>Grammar</a>
      <a href="#sentences" aria-current={screen === "sentences" ? "page" : undefined}>Sentences</a>
      <a href="#translate" aria-current={screen === "translate" ? "page" : undefined}>Translate</a>
      <a href="#prayers" aria-current={screen === "prayers" ? "page" : undefined}>Prayers</a>
      <a href="#about" aria-current={screen === "about" ? "page" : undefined}>About</a>
    </nav>
  </header>

  {#if screen === "sentences"}
    <Tutor />
  {:else if screen === "translate"}
    <Translate />
  {:else if screen === "word"}
    <WordDetail wordKey={searchQuery} />
  {:else if screen === "declensions"}
    <Declensions />
  {:else if screen === "conjugations"}
    <Conjugations />
  {:else if screen === "grammar"}
    <Grammar />
  {:else if screen === "search"}
    <SearchResults query={searchQuery} />
  {:else if screen === "about"}
    <About />
  {:else if screen === "prayers"}
    <Prayers />
  {:else if screen === "dictionary"}
    <Dictionary />
  {:else}
    <Home />
  {/if}
</div>

<style>
  .shell {
    overflow-anchor: none;
  }

  .bar {
    position: relative;
    z-index: 1;
    display: flex;
    justify-content: center;
    padding: 0.85rem 1.25rem 0.7rem;
    border-bottom: 3px double var(--line);
    background: var(--paper);
  }

  nav {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.5rem 2.25rem;
    font-family: var(--display);
    font-size: 0.85rem;
    letter-spacing: 0.12em;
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

  a:focus-visible {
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
</style>
