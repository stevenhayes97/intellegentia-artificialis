<script lang="ts">
  import colosseum from "./assets/colosseum-rome.jpg";
  import DictionaryLookup from "./DictionaryLookup.svelte";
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

    <DictionaryLookup inputId="lookup-dict" />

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

  a:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
</style>
