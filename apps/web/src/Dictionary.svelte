<script lang="ts">
  import { onDestroy } from "svelte";
  import colosseum from "./assets/colosseum-rome.jpg";
  import { searchWords, suggestWords, type WordMatch } from "./api";
  import { navigateIfSingleSearchMatch } from "./search-route";
  import { SUGGEST_PAUSE_MS, createKeystrokePause } from "./suggest-pause";

  let query = $state("");
  let matches = $state<WordMatch[]>([]);
  let settledQuery = $state("");
  let suggesting = $state(false);
  let suggestError = $state("");
  let requestId = 0;
  const pause = createKeystrokePause(SUGGEST_PAUSE_MS);

  async function onSearch(event: SubmitEvent) {
    event.preventDefault();
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      location.hash = `search/${encodeURIComponent(trimmed)}`;
      return;
    }
    try {
      const result = await searchWords(trimmed);
      if (navigateIfSingleSearchMatch(result.matches)) return;
    } catch {
      /* fall through to results page */
    }
    location.hash = `search/${encodeURIComponent(trimmed)}`;
  }

  function onQueryInput(event: Event) {
    const current = event.currentTarget instanceof HTMLInputElement ? event.currentTarget.value : query;
    requestId += 1;
    const generation = requestId;
    matches = [];
    settledQuery = "";
    suggesting = false;
    suggestError = "";
    if (!current.trim()) {
      pause.cancel();
      return;
    }
    pause.keystroke(() => {
      void loadSuggestions(current, generation);
    });
  }

  async function loadSuggestions(current: string, generation: number) {
    suggesting = true;
    suggestError = "";
    try {
      const result = await suggestWords(current);
      if (generation !== requestId) return;
      matches = result.matches;
      settledQuery = current;
    } catch (err) {
      if (generation !== requestId) return;
      matches = [];
      settledQuery = current;
      suggestError = err instanceof Error ? err.message : "Could not load matches.";
    } finally {
      if (generation === requestId) suggesting = false;
    }
  }

  onDestroy(() => pause.cancel());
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
    <p class="where">Dictionary · Colosseum, Rome</p>
    <h1>Search</h1>
    <p class="lede">Look up Latin or English headwords and inflected forms.</p>

    <form onsubmit={onSearch}>
      <label for="lookup-dict">Look up a word</label>
      <div class="search">
        <input
          id="lookup-dict"
          type="search"
          bind:value={query}
          oninput={onQueryInput}
          autocomplete="off"
          spellcheck="false"
          placeholder="Latin or English"
        />
        <button type="submit">Search</button>
      </div>
    </form>

    <div class="matches" aria-live="polite">
      {#if suggestError}
        <p class="match-msg">{suggestError}</p>
      {:else if settledQuery === query && query.trim() && matches.length === 0 && !suggesting}
        <p class="match-msg">No matching Latin words. Submit the search to look through English meanings too.</p>
      {:else if matches.length > 0}
        <ul>
          {#each matches as match (match.key)}
            <li>
              <a href={`#word/${encodeURIComponent(match.key)}`}>
                <span class="lemma" lang="la">{match.headword}</span>
                {#if match.gloss}<span class="match-gloss">{match.gloss}</span>{/if}
              </a>
            </li>
          {/each}
        </ul>
      {/if}
    </div>

    <section class="results-placeholder" aria-labelledby="results-heading">
      <h2 id="results-heading" class="results-heading">Search results</h2>
      <p class="empty">
        Submit a search to see every matching headword in a table. Suggestions above link straight to an entry when you
        already know the lemma.
      </p>
    </section>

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
    max-width: min(52rem, 100%);
    margin: 0 auto;
    padding: 1.7rem 1.75rem 1.3rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    outline: 1px solid var(--line);
    outline-offset: -5px;
    background: var(--sheet);
    box-shadow: var(--shadow);
  }

  h1 {
    margin: 0;
    font-size: clamp(1.9rem, 6.5vw, 2.4rem);
    text-align: center;
    letter-spacing: 0.05em;
  }

  .where,
  .lede,
  .empty,
  .match-msg,
  label,
  .results-heading {
    color: var(--muted);
  }

  .where {
    margin: 0 0 0.5rem;
    text-align: center;
    font-family: var(--display);
    font-size: 0.72rem;
    letter-spacing: 0.18em;
  }

  .lede {
    margin: 0.4rem 0 1.25rem;
    text-align: center;
    font-size: 0.95rem;
    line-height: 1.45;
  }

  label {
    display: block;
    margin-bottom: 0.35rem;
    font-size: 0.95rem;
  }

  .search {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem;
  }

  input,
  button {
    font: inherit;
    height: 2.75rem;
  }

  input {
    flex: 1 1 14rem;
    min-width: 0;
    padding: 0 0.8rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--card);
    color: var(--ink);
  }

  input:focus-visible {
    border-color: var(--accent);
  }

  button {
    padding: 0 1.2rem;
    border: 0;
    border-radius: var(--radius);
    background: var(--accent);
    color: #fffdf8;
    font-family: var(--display);
    font-size: 0.8rem;
    letter-spacing: 0.12em;
    cursor: pointer;
  }

  button:hover {
    background: var(--accent-dark);
  }

  .matches {
    margin-top: 1rem;
  }

  .matches ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }

  .matches li {
    border-top: 1px solid var(--line);
  }

  .matches a {
    display: flex;
    justify-content: space-between;
    gap: 1rem;
    padding: 0.55rem 0;
    color: inherit;
    text-decoration: none;
  }

  .matches a:hover .lemma {
    color: var(--accent);
  }

  .lemma {
    font-size: 1.05rem;
  }

  .match-gloss {
    color: var(--muted);
  }

  .match-msg {
    margin: 0;
    line-height: 1.45;
  }

  .results-placeholder {
    margin-top: 1.75rem;
    padding-top: 1.25rem;
    border-top: 1px solid var(--line);
  }

  .results-heading {
    margin: 0 0 0.5rem;
    font-family: var(--display);
    font-size: 0.72rem;
    font-weight: 600;
    letter-spacing: 0.18em;
    text-transform: uppercase;
    text-align: center;
  }

  .empty {
    margin: 0;
    text-align: center;
    line-height: 1.5;
  }

  .credit {
    margin: 1.6rem 0 0;
    padding-top: 0.75rem;
    border-top: 1px solid var(--line);
    font-size: 0.85rem;
    line-height: 1.45;
    color: var(--muted);
  }

  .credit a {
    color: inherit;
  }

  input:focus-visible,
  button:focus-visible,
  a:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
</style>
