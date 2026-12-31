<script lang="ts">
  import colosseum from "./assets/colosseum-rome.jpg";
  import DictionaryLookup from "./DictionaryLookup.svelte";
</script>

<main class="photo-page">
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
    <p class="lede small">Look up Latin or English headwords and inflected forms.</p>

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
  .ground {
    object-position: center 18%;
  }

  .card {
    max-width: 52rem;
  }

  .empty,
  .results-heading {
    color: var(--muted);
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
    margin-top: 1.6rem;
  }

  a:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
</style>
