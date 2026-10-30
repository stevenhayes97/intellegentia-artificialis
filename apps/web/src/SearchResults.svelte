<script lang="ts">
  import colosseum from "./assets/colosseum-rome.jpg";
  import { searchWords, type WordMatch } from "./api";

  let { query }: { query: string } = $props();

  let trimmed = $derived(query.trim());
  let matches = $state<WordMatch[] | null>(null);
  let error = $state("");
  let requestId = 0;

  $effect(() => {
    const current = trimmed;
    if (current.length < 2) {
      matches = [];
      error = "";
      return;
    }

    const generation = ++requestId;
    matches = null;
    error = "";
    searchWords(current)
      .then((result) => {
        if (generation !== requestId) return;
        matches = result.matches;
      })
      .catch((err: unknown) => {
        if (generation !== requestId) return;
        matches = [];
        error = err instanceof Error ? err.message : "Could not load results.";
      });
  });
</script>

<main class="page">
  <img
    class="ground"
    src={colosseum}
    width="1800"
    height="1200"
    alt="The Colosseum in Rome, its arched stone tiers seen from below against a pale sky."
  />

  <article class="card">
    <p class="where">Colosseum, Rome</p>
    <h1>Results</h1>
    {#if trimmed}
      <p class="lede">{trimmed}</p>
    {/if}

    <div class="results" aria-live="polite">
      {#if trimmed.length < 2}
        <p class="empty">Enter at least two letters.</p>
      {:else if error}
        <p class="empty">{error}</p>
      {:else if matches === null}
        <p class="empty">Looking up that spelling.</p>
      {:else if matches.length === 0}
        <p class="empty">No entry for that spelling.</p>
      {:else}
        <ul>
          {#each matches as match (match.key)}
            <li>
              <a class="lemma" lang="la" href="#word/{encodeURIComponent(match.key)}">{match.headword}</a>
              <p class="gloss">{[match.partOfSpeech, match.gloss].filter(Boolean).join(" · ")}</p>
            </li>
          {/each}
        </ul>
      {/if}
    </div>

    <p class="credit">
      Photograph: Colosseum, Rome,
      <a href="https://commons.wikimedia.org/wiki/File:Exterior_of_the_Colosseum_(1).jpg">Joseolgon</a>
      (CC BY 4.0).
    </p>
  </article>
</main>

<style>
  .page {
    position: relative;
    min-height: calc(100vh - 3.25rem);
    padding: clamp(4.5rem, 16vh, 9rem) 1.25rem 3rem;
  }

  .ground {
    position: fixed;
    z-index: 0;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: center 18%;
    pointer-events: none;
  }

  .card {
    position: relative;
    z-index: 1;
    max-width: 40rem;
    margin: 0 auto;
    padding: 1.4rem 1.4rem 1.2rem;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: rgba(246, 240, 230, 0.94);
  }

  h1 {
    margin: 0;
    font-size: 2.4rem;
    font-weight: normal;
    text-align: center;
    letter-spacing: 0.01em;
  }

  .where,
  .lede,
  .gloss,
  .empty,
  .credit {
    color: var(--muted);
  }

  .where {
    margin: 0 0 0.35rem;
    text-align: center;
    font-size: 0.95rem;
  }

  .lede {
    margin: 0.35rem 0 0;
    text-align: center;
    overflow-wrap: anywhere;
  }

  .results {
    margin-top: 1rem;
  }

  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }

  li {
    padding: 0.7rem 0;
    border-top: 1px solid var(--line);
  }

  .lemma {
    margin: 0;
    font-size: 1.15rem;
  }

  a.lemma {
    color: var(--accent);
    text-decoration: underline;
    text-underline-offset: 0.15em;
  }

  .gloss,
  .empty {
    margin: 0.1rem 0 0;
  }

  .credit {
    margin: 1.4rem 0 0;
    font-size: 0.85rem;
    line-height: 1.45;
  }

  .credit a {
    color: inherit;
  }

  a:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
</style>
