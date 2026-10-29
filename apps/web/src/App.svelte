<script lang="ts">
  import { onMount } from "svelte";
  import Conjugations from "./Conjugations.svelte";
  import Declensions from "./Declensions.svelte";
  import Dictionary from "./Dictionary.svelte";
  import Tutor from "./Tutor.svelte";
  import WordDetail from "./WordDetail.svelte";

  type Screen = "dictionary" | "declensions" | "conjugations" | "sentences" | "word";

  function readScreen(): Screen {
    const hash = location.hash.replace(/^#/, "");
    if (hash === "sentences" || hash === "tutor") return "sentences";
    if (hash === "word" || hash === "word/puella") return "word";
    if (hash === "declensions" || hash === "declinations") return "declensions";
    if (hash === "conjugations" || hash === "conjugation") return "conjugations";
    return "dictionary";
  }

  let screen = $state<Screen>(readScreen());

  $effect(() => {
    const titles: Record<Screen, string> = {
      dictionary: "Dictionary",
      declensions: "Declensions",
      conjugations: "Conjugations",
      sentences: "Sentences",
      word: "puella",
    };
    document.title = titles[screen];
  });

  function onHashChange() {
    screen = readScreen();
    window.scrollTo(0, 0);
  }

  onMount(() => {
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
    <WordDetail />
  {:else if screen === "declensions"}
    <Declensions />
  {:else if screen === "conjugations"}
    <Conjugations />
  {:else}
    <Dictionary />
  {/if}
</div>

<style>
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
