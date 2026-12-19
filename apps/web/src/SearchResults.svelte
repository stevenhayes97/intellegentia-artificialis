<script lang="ts" module>
  const CRIES = [
    { latin: "Eheu!", english: "Oh no!" },
    { latin: "Heu!", english: "Alas!" },
    { latin: "Vae!", english: "Woe!" },
    { latin: "Me miserum!", english: "Oh man!" },
    { latin: "Malum!", english: "Darn it!" },
  ] as const;

  const cry = CRIES[Math.floor(Math.random() * CRIES.length)];
</script>

<script lang="ts">
  import colosseum from "./assets/colosseum-rome.jpg";
  import { searchWords, type WordMatch } from "./api";
  import DictionarySearchBar from "./DictionarySearchBar.svelte";
  import { navigateIfSingleSearchMatch, submitDictionarySearch } from "./search-route";
  import { markSearchReturn } from "./search-return";
  import { loadSearchOptions, type PartOfSpeechFilter, type SearchLanguage } from "./search-language";
  import { formatSpeechType } from "./speech-type";
  import { referenceHref, referenceLead, referenceTag, showReferenceTag } from "./entry-reference";

  let { query }: { query: string } = $props();

  // Writable derived: follows `query` on navigation, while the search bar can edit it locally.
  let draft = $derived(query);
  const initialOptions = loadSearchOptions();
  let searchLanguage = $state<SearchLanguage>(initialOptions.language);
  let partsOfSpeech = $state<PartOfSpeechFilter[]>(initialOptions.partsOfSpeech);

  let trimmed = $derived(query.trim());

  function onSearch(event: SubmitEvent) {
    event.preventDefault();
    void submitDictionarySearch(draft, (trimmed) => searchWords(trimmed, searchLanguage, partsOfSpeech));
  }
  let matches = $state<WordMatch[] | null>(null);
  let error = $state("");
  let requestId = 0;

  $effect(() => {
    const current = trimmed;
    const language = searchLanguage;
    const pos = partsOfSpeech;
    if (current.length < 2) {
      matches = [];
      error = "";
      return;
    }

    const generation = ++requestId;
    matches = null;
    error = "";
    searchWords(current, language, pos)
      .then((result) => {
        if (generation !== requestId) return;
        if (navigateIfSingleSearchMatch(result.matches)) return;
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

    <form class="lookup" onsubmit={onSearch}>
      <DictionarySearchBar
        inputId="lookup-results"
        bind:query={draft}
        bind:language={searchLanguage}
        bind:partsOfSpeech
        labelMargin="results"
      />
    </form>

    <div class="results" aria-live="polite">
      {#if trimmed.length < 2}
        <p class="empty">Enter at least two letters.</p>
      {:else if error}
        <p class="empty">{error}</p>
      {:else if matches === null}
        <p class="empty">Looking up that spelling.</p>
      {:else if matches.length === 0}
        <p class="cry"><span lang="la">{cry.latin}</span> <span class="cry-en">{cry.english}</span></p>
        <p class="empty">No word exists for that search. Check the spelling and try again.</p>
      {:else}
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">Latin</th>
                <th scope="col">Definition</th>
                <th scope="col">Part of speech</th>
              </tr>
            </thead>
            <tbody>
              {#each matches as match (match.key)}
                <tr>
                  <td>
                    <a
                      class="lemma"
                      lang="la"
                      href="#word/{encodeURIComponent(match.key)}"
                      onclick={() => markSearchReturn(trimmed)}
                    >
                      {match.headword}
                    </a>
                    {#if match.properNameKind === "proper_noun"}
                      <abbr class="proper-mark" title="Proper noun">pn</abbr>
                    {:else if match.properNameKind === "proper_adjective"}
                      <abbr class="proper-mark" title="Proper adjective (gentilic)">pa</abbr>
                    {/if}
                    {#if match.reference && showReferenceTag(match.reference, match.gloss)}
                      {@const tag = referenceTag(match.reference)}
                      <span
                        class="reference-mark"
                        class:spurious={match.reference.relation === "spurious"}
                        title={tag.title}
                      >
                        {tag.label}
                      </span>
                    {/if}
                    <span class="pos-stacked">{formatSpeechType(match)}</span>
                  </td>
                  <td class="def">
                    {#if match.reference?.relation === "spurious" && !match.gloss}
                      <span class="reference-def">Not a Latin word</span>
                    {:else if match.reference && match.reference.target && !match.gloss}
                      {@const href = referenceHref(match.reference)}
                      <span class="reference-def">
                        {referenceLead(match.reference)}
                        {#if href}
                          <a lang="la" {href} onclick={() => markSearchReturn(trimmed)}>{match.reference.target}</a>
                        {:else}
                          <span lang="la">{match.reference.target}</span>
                        {/if}
                      </span>
                    {:else if match.gloss}
                      {#each match.gloss.split(/,\s*/) as sense, index (index)}
                        {#if index > 0}<span class="def-sep" aria-hidden="true">, </span>{/if}
                        <span class="def-sense">{sense}</span>
                      {/each}
                    {:else}
                      -
                    {/if}
                  </td>
                  <td class="pos">{formatSpeechType(match)}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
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
    /* Extra horizontal inset on narrow screens so the card does not hug the viewport edge. */
    padding: clamp(4.5rem, 16vh, 9rem) clamp(1rem, 5vw, 1.75rem) 3rem;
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
    padding: 1.7rem clamp(1rem, 4vw, 1.75rem) 1.3rem;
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
  .empty,
  .credit {
    color: var(--muted);
  }

  .where {
    margin: 0 0 0.5rem;
    text-align: center;
    font-family: var(--display);
    font-size: 0.72rem;
    letter-spacing: 0.18em;
  }

  .results {
    margin-top: 1.25rem;
    padding-top: 1.25rem;
    border-top: 1px solid var(--line);
  }

  .table-wrap {
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
  }

  table {
    width: 100%;
    border-collapse: collapse;
    /*
     * Auto layout at every width: the column widths below are preferences, and the Latin
     * column still grows to fit its longest word, so a headword is never split mid-word.
     */
    table-layout: auto;
    font-size: 0.95rem;
  }

  th,
  td {
    padding: 0.55rem clamp(0.35rem, 1.5vw, 0.6rem);
    border-top: 1px solid var(--line);
    vertical-align: top;
    text-align: left;
  }

  /*
   * Phones: three columns leave the Latin too little room (the Definition and Part of speech
   * headers alone take about 175px), so the part of speech moves under the headword.
   */
  .pos-stacked {
    display: none;
  }

  @media (max-width: 29.99rem) {
    th:nth-child(3),
    td:nth-child(3) {
      display: none;
    }

    .pos-stacked {
      display: block;
      margin-top: 0.15rem;
      color: var(--muted);
      font-size: 0.85rem;
      line-height: 1.3;
    }
  }

  @media (min-width: 40rem) {
    th:nth-child(1),
    td:nth-child(1) {
      width: 26%;
    }

    th:nth-child(3),
    td:nth-child(3) {
      width: 28%;
    }
  }

  th {
    font-family: var(--display);
    font-size: 0.68rem;
    font-weight: 600;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--muted);
  }

  thead th {
    border-top: none;
    padding-top: 0;
  }

  .lemma {
    display: inline-block;
    margin: 0;
    font-size: 1.05rem;
    /*
     * Never break a headword inside a word: browsers have no Latin hyphenation, so a split
     * shows no hyphen and "circumsedeo" reads as two words. Multi-word headwords still wrap
     * at spaces; the table makes room for the longest single word.
     */
    overflow-wrap: normal;
    word-break: normal;
    hyphens: manual;
  }

  .proper-mark {
    margin-left: 0.35rem;
    padding: 0.05rem 0.3rem;
    border: 1px solid var(--line);
    border-radius: 0.2rem;
    font-family: var(--display);
    font-size: 0.58rem;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-decoration: none;
    text-transform: uppercase;
    color: var(--muted);
    vertical-align: super;
    cursor: help;
  }

  .reference-mark {
    margin-left: 0.35rem;
    padding: 0.05rem 0.3rem;
    border: 1px solid var(--line);
    border-radius: 0.2rem;
    font-family: var(--display);
    font-size: 0.58rem;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--muted);
    vertical-align: super;
    white-space: nowrap;
    cursor: help;
  }

  .reference-mark.spurious {
    border-style: dashed;
  }

  .reference-def {
    color: var(--muted);
    font-style: italic;
  }

  .reference-def a {
    font-style: normal;
    color: var(--accent);
    text-decoration: underline;
    text-decoration-thickness: 1px;
    text-decoration-color: var(--rule);
    text-underline-offset: 0.2em;
  }

  .reference-def a:hover {
    color: var(--ink);
    text-decoration-color: var(--ink);
  }

  .def {
    line-height: 1.45;
    min-width: 0;
    overflow-wrap: anywhere;
    hyphens: auto;
  }

  .def-sense {
    display: inline;
  }

  .def-sep {
    color: var(--muted);
  }

  .pos {
    /* Wrap only between words ("noun · / feminine (III)"); the definition column absorbs the squeeze. */
    overflow-wrap: normal;
    color: var(--muted);
    font-size: 0.92rem;
    line-height: 1.35;
  }

  a.lemma {
    color: var(--accent);
    text-decoration: underline;
    text-decoration-thickness: 1px;
    text-decoration-color: var(--rule);
    text-underline-offset: 0.2em;
  }

  a.lemma:hover {
    color: var(--ink);
    text-decoration-color: var(--ink);
  }

  .empty {
    margin: 0.1rem 0 0;
    text-align: center;
  }

  .cry {
    margin: 0.15rem 0 0.45rem;
    text-align: center;
    font-family: var(--display);
    font-size: 1.7rem;
    letter-spacing: 0.05em;
  }

  .cry-en {
    margin-left: 0.2rem;
    font-family: var(--text);
    font-size: 1rem;
    letter-spacing: 0;
    color: var(--muted);
  }

  .credit {
    margin: 1.6rem 0 0;
    padding-top: 0.75rem;
    border-top: 1px solid var(--line);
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
