<script lang="ts">
  import { lookup } from "./dictionary";

  let { query }: { query: string } = $props();

  let trimmed = $derived(query.trim());
  let entries = $derived(lookup(trimmed));
</script>

<main class="page">
  <article class="card">
    <h1>Results</h1>
    {#if trimmed}
      <p class="lede">{trimmed}</p>
    {/if}

    <div class="results" aria-live="polite">
      {#if trimmed.length < 2}
        <p class="empty">Enter at least two letters.</p>
      {:else if entries.length === 0}
        <p class="empty">No entry for that spelling.</p>
      {:else}
        <ul>
          {#each entries as entry (entry.lemma)}
            <li>
              {#if entry.lemma === "puella"}
                <a class="lemma" href="#word/puella">{entry.principal}</a>
              {:else}
                <p class="lemma">{entry.principal}</p>
              {/if}
              <p class="gloss">{entry.part} · {entry.gloss}</p>
            </li>
          {/each}
        </ul>
      {/if}
    </div>
  </article>
</main>

<style>
  .page {
    padding: 2.5rem 1.25rem 3rem;
  }

  .card {
    max-width: 40rem;
    margin: 0 auto;
    padding: 1.4rem 1.4rem 1.2rem;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: var(--card);
  }

  h1 {
    margin: 0;
    font-size: 2.4rem;
    font-weight: normal;
    text-align: center;
    letter-spacing: 0.01em;
  }

  .lede,
  .gloss,
  .empty {
    color: var(--muted);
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

  a:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
</style>
