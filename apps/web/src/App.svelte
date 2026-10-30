<script lang="ts">
  import { onMount } from "svelte";
  import Conjugations from "./Conjugations.svelte";
  import Declensions from "./Declensions.svelte";
  import Dictionary from "./Dictionary.svelte";
  import SearchResults from "./SearchResults.svelte";
  import Tutor from "./Tutor.svelte";
  import WordDetail from "./WordDetail.svelte";

  type Screen = "dictionary" | "declensions" | "conjugations" | "sentences" | "word" | "search";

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
    if (hash.startsWith("search/")) return { screen: "search", query: decodeQuery(hash.slice("search/".length)) };
    return { screen: "dictionary", query: "" };
  }

  const initialRoute = readRoute();
  let screen = $state<Screen>(initialRoute.screen);
  let searchQuery = $state(initialRoute.query);

  $effect(() => {
    const titles: Record<Exclude<Screen, "word">, string> = {
      dictionary: "Dictionary",
      declensions: "Declensions",
      conjugations: "Conjugations",
      sentences: "Sentences",
      search: "Results",
    };
    document.title = screen === "word" ? searchQuery || "Word" : titles[screen];
  });

  function showTop() {
    window.scrollTo(0, 0);
  }

  function onHashChange() {
    const route = readRoute();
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
      <a href="#dictionary" aria-current={screen === "dictionary" ? "page" : undefined}>Dictionary</a>
      <a href="#declensions" aria-current={screen === "declensions" ? "page" : undefined}>Declensions</a>
      <a href="#conjugations" aria-current={screen === "conjugations" ? "page" : undefined}>Conjugations</a>
      <a href="#sentences" aria-current={screen === "sentences" ? "page" : undefined}>Sentences</a>
    </nav>
  </header>

  {#if screen === "sentences"}
    <Tutor />
  {:else if screen === "word"}
    <WordDetail wordKey={searchQuery} />
  {:else if screen === "declensions"}
    <Declensions />
  {:else if screen === "conjugations"}
    <Conjugations />
  {:else if screen === "search"}
    <SearchResults query={searchQuery} />
  {:else}
    <Dictionary />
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
    justify-content: flex-end;
    padding: 0.75rem 1.25rem;
    border-bottom: 1px solid var(--line);
    background: var(--paper);
  }

  nav {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 0.75rem 1.25rem;
  }

  a {
    color: var(--accent);
    text-decoration: none;
  }

  a[aria-current="page"] {
    color: var(--ink);
    text-decoration: underline;
    text-underline-offset: 0.2em;
  }

  a:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
</style>
