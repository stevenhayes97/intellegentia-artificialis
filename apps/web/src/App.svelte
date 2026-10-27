<script lang="ts">
  import { onMount } from "svelte";
  import Dictionary from "./Dictionary.svelte";
  import Tutor from "./Tutor.svelte";

  type Screen = "dictionary" | "sentences";

  function readScreen(): Screen {
    const hash = location.hash.replace(/^#/, "");
    if (hash === "sentences" || hash === "tutor") return "sentences";
    return "dictionary";
  }

  let screen = $state<Screen>(readScreen());

  $effect(() => {
    document.title = screen === "sentences" ? "Sentences" : "Dictionary";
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
      <a href="#sentences" aria-current={screen === "sentences" ? "page" : undefined}>Sentences</a>
    </nav>
  </header>

  {#if screen === "sentences"}
    <Tutor />
  {:else}
    <Dictionary />
  {/if}
</div>

<style>
  .bar {
    display: flex;
    justify-content: flex-end;
    padding: 0.75rem 1.25rem;
    border-bottom: 1px solid var(--line);
    background: var(--paper);
  }

  nav {
    display: flex;
    gap: 1.25rem;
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
