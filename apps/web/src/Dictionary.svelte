<script lang="ts">
  import basilica from "./assets/st-peters-basilica.jpg";
  import { lookup } from "./dictionary";

  let query = $state("");
  let entries = $derived(lookup(query));
  let searching = $derived(query.trim().length >= 2);

  function onSearch(event: SubmitEvent) {
    event.preventDefault();
  }
</script>

<main class="home">
  <figure class="banner">
    <img
      src={basilica}
      width="1800"
      height="1282"
      alt="Facade of St. Peter's Basilica at dusk, the dome and the Latin frieze lit against a pale sky."
    />
  </figure>
  <div class="sheet">
  <p class="where">St. Peter's Basilica, Rome</p>

  <h1>Magister</h1>
  <p class="greeting">Salve. <span>Hello.</span></p>

  <form onsubmit={onSearch}>
    <label for="lookup">Look up a word</label>
    <div class="search">
      <input
        id="lookup"
        type="search"
        bind:value={query}
        autocomplete="off"
        spellcheck="false"
        placeholder="Latin or English"
      />
      <button type="submit">Search</button>
    </div>
  </form>

  <div class="results" aria-live="polite">
    {#if searching && entries.length === 0}
      <p class="empty">No entry for that spelling.</p>
    {:else if entries.length > 0}
      <ul>
        {#each entries as entry (entry.lemma)}
          <li>
            <p class="lemma">{entry.principal}</p>
            <p class="gloss">{entry.part} · {entry.gloss}</p>
          </li>
        {/each}
      </ul>
    {/if}
  </div>

  <p class="credit">
    Photograph: St. Peter's Basilica,
    <a href="https://commons.wikimedia.org/wiki/File:Basilica_Sancti_Petri_blue_hour.jpg">Jebulon</a>
    (CC0).
  </p>
  </div>
</main>

<style>
  .home {
    padding: 0 0 3rem;
  }

  .banner {
    margin: 0;
  }

  .banner img {
    display: block;
    width: 100%;
    height: min(32rem, 52vh);
    min-height: 14rem;
    object-fit: cover;
    object-position: center 30%;
    background: var(--card);
  }

  .sheet {
    max-width: 40rem;
    margin: 0 auto;
    padding: 1.15rem 1.25rem 0;
  }

  .where,
  .credit,
  .greeting span,
  .gloss,
  .empty,
  label {
    color: var(--muted);
  }

  .where {
    margin: 0 0 0.85rem;
    text-align: center;
    font-size: 0.95rem;
  }

  h1 {
    margin: 0;
    font-size: 2.6rem;
    font-weight: normal;
    letter-spacing: 0.03em;
    text-align: center;
  }

  .greeting {
    margin: 0.2rem 0 1.35rem;
    text-align: center;
    font-size: 1.35rem;
  }

  .greeting span {
    font-size: 1rem;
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
    padding: 0 0.7rem;
    border: 1px solid var(--line);
    border-radius: 6px;
    background: var(--card);
    color: var(--ink);
  }

  button {
    padding: 0 1rem;
    border: 0;
    border-radius: 6px;
    background: var(--accent);
    color: #fffdf8;
    cursor: pointer;
  }

  button:hover {
    background: #582f22;
  }

  input:focus-visible,
  button:focus-visible,
  a:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }

  .results {
    min-height: 1.5rem;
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

  .gloss,
  .empty {
    margin: 0.1rem 0 0;
  }

  .credit {
    margin: 2rem 0 0;
    font-size: 0.85rem;
    line-height: 1.45;
  }

  .credit a {
    color: inherit;
  }
</style>
