<script lang="ts">
  import forum from "./assets/forum-romanum-columns.jpg";
  import { ApiError, fetchWord, searchWords, type SenseNode, type WordPage } from "./api";
  import { degreeGuides, loadAdjectiveExamples } from "./adjective-degrees";
  import type { AdjectiveExamples } from "./adjective-examples";
  import DegreesSection from "./DegreesSection.svelte";
  import DictionarySearchBar from "./DictionarySearchBar.svelte";
  import { onlyPlaceSenses } from "./entry-reference";
  import GovernmentSection from "./GovernmentSection.svelte";
  import MetaParts from "./MetaParts.svelte";
  import OriginSection from "./OriginSection.svelte";
  import ParadigmTable from "./ParadigmTable.svelte";
  import PluralSection from "./PluralSection.svelte";
  import { prepositionSpellingGuide } from "./preposition-spelling";
  import PrepositionSpelling from "./PrepositionSpelling.svelte";
  import PrincipalLine from "./PrincipalLine.svelte";
  import PronunciationSection from "./PronunciationSection.svelte";
  import ReferenceNote from "./ReferenceNote.svelte";
  import { loadSearchOptions, type PartOfSpeechFilter, type SearchLanguage } from "./search-language";
  import { readSearchReturn, searchReturnHash } from "./search-return";
  import { submitDictionarySearch } from "./search-route";
  import type { SetPhrase } from "./set-phrases";
  import SetPhraseList from "./SetPhraseList.svelte";
  import { formatConjugationRoman, wordMetaParts } from "./speech-type";
  import WordSection from "./WordSection.svelte";
  import { searchHref } from "./page-links";

  let { wordKey }: { wordKey: string } = $props();

  let lookupQuery = $state("");
  const initialSearchOptions = loadSearchOptions();
  let searchLanguage = $state<SearchLanguage>(initialSearchOptions.language);
  let partsOfSpeech = $state<PartOfSpeechFilter[]>(initialSearchOptions.partsOfSpeech);

  function onLookup(event: SubmitEvent) {
    event.preventDefault();
    void submitDictionarySearch(lookupQuery, (trimmed) => searchWords(trimmed, searchLanguage, partsOfSpeech));
  }

  let page = $state<WordPage | null>(null);
  let adjectiveExamples = $state<AdjectiveExamples | null>(null);
  let setPhrases = $state<SetPhrase[]>([]);
  let error = $state("");
  let notFound = $state(false);
  let loading = $state(true);

  /** The page is still useful without its phrases, so a failed load only leaves them out. */
  const loadSetPhraseList = () => import("./set-phrases").catch(() => null);

  $effect(() => {
    const key = wordKey;
    lookupQuery = "";
    let cancelled = false;
    loading = true;
    error = "";
    notFound = false;
    page = null;
    Promise.all([fetchWord(key), loadSetPhraseList()])
      .then(async ([result, phraseList]) => {
        // Wait for the example sentences so they don't change under the reader.
        const examples = result.degrees ? await loadAdjectiveExamples(result.word.key) : null;
        if (cancelled) return;
        adjectiveExamples = examples;
        setPhrases = phraseList?.setPhrasesFor(result.word.key) ?? [];
        page = result;
        loading = false;
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        error = err instanceof ApiError ? err.message : "Could not load that word.";
        notFound = err instanceof ApiError && err.status === 404;
        loading = false;
      });
    return () => {
      cancelled = true;
    };
  });

  const rankedDefinitions = $derived(page?.customDefinition ?? []);
  // Usage examples sit in their own section so the definitions above stay plain English meanings.
  const illustrated = $derived(rankedDefinitions.filter((item) => item.examples.length > 0));
  const conjugationRoman = $derived(
    page && page.word.conjugation != null ? formatConjugationRoman(page.word.conjugation) : null,
  );
  const metaParts = $derived(page ? wordMetaParts(page.word) : []);
  let glossIcon = $state<string | null>(null);
  $effect(() => {
    glossIcon = null;
    if (!page) return;
    let current = true;
    const { gloss } = page.word;
    const key = wordKey;
    // The icon list is as big as the page's own code, so it loads after the word, not before it.
    void import("./word-gloss-icons").then(
      async ({ loadWordGlossIconHtml }) => {
        const svg = await loadWordGlossIconHtml(key, gloss);
        if (current) glossIcon = svg;
      },
      () => {
        // The icon is a decoration: without its list the page is still complete.
      },
    );
    return () => {
      current = false;
    };
  });
  const prepositionSpelling = $derived(page ? prepositionSpellingGuide(page.word.key) : null);
  const degrees = $derived(degreeGuides(page?.degrees ?? null, adjectiveExamples));

  /** The results are always the page before this one, so go back to them instead of opening them anew at the top. */
  function onBackToSearch(event: MouseEvent) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    history.back();
  }

  const searchReturn = $derived.by(() => {
    // The stored search is not Svelte state. Ask again for each word, or a word opened from this one keeps the link.
    void wordKey;
    return searchReturnHash();
  });
  const searchReturnLabel = $derived.by(() => {
    const query = readSearchReturn();
    if (query == null) return null;
    const trimmed = query.trim();
    return trimmed ? `Back to search for “${trimmed}”` : "Back to search";
  });
</script>

{#snippet senseList(nodes: SenseNode[])}
  <ul class="senses">
    {#each nodes as node (node.path)}
      <li>
        <p>{node.text}</p>
        {#if node.children.length > 0}
          {@render senseList(node.children)}
        {/if}
      </li>
    {/each}
  </ul>
{/snippet}

<main class="detail">
  <img
    class="ground"
    src={forum}
    width="1800"
    height="1202"
    alt="Columns in the Roman Forum, seen through the Arch of Septimius Severus."
  />

  <div class="top-strip">
    {#if searchReturn && searchReturnLabel}
      <a class="back-search" href={searchReturn} aria-label={searchReturnLabel} onclick={onBackToSearch}>
        ← Back to search
      </a>
    {/if}
    <form class="lookup" role="search" onsubmit={onLookup}>
      <DictionarySearchBar
        inputId="lookup-word"
        compact
        bind:query={lookupQuery}
        bind:language={searchLanguage}
        bind:partsOfSpeech
      />
    </form>
  </div>

  <article class="card">
    <p class="where">Roman Forum, Rome</p>
    {#if loading}
      <p class="note">Looking up that word.</p>
    {:else if error}
      <p class="note">{error}</p>
      {#if notFound}
        <p class="note">
          <a href={searchHref(wordKey)}>
            Search the dictionary for <span lang="la">{wordKey}</span>
          </a>
        </p>
      {/if}
    {:else if page}
      <h1 lang="la">{page.word.headword}</h1>
      {#if page.word.principal}
        <PrincipalLine principal={page.word.principal} highlight={page.word.principalHighlight} {conjugationRoman} />
      {/if}
      {#if metaParts.length > 0}
        <p class="meta">
          <MetaParts parts={metaParts} />
        </p>
      {/if}

      {#if page.reference}
        <ReferenceNote
          reference={page.reference}
          hasOwnDefinition={rankedDefinitions.length > 0}
          hasSenses={page.lewisShort.length > 0}
        />
      {/if}

      {#if prepositionSpelling}
        <PrepositionSpelling guide={prepositionSpelling} />
      {/if}

      {#if page.word.gloss || glossIcon}
        <div class="gloss-block">
          {#if page.word.gloss}
            <p class="def">{page.word.gloss}</p>
          {/if}
          {#if glossIcon}
            <div class="gloss-icon" class:gloss-icon--solo={!page.word.gloss}>{@html glossIcon}</div>
          {/if}
        </div>
      {/if}

      {#if page.pronunciation}
        <PronunciationSection guide={page.pronunciation} />
      {/if}

      {#if page.table}
        <WordSection title={page.table.kind === "declension" ? "Declension" : "Conjugation"}>
          <ParadigmTable table={page.table} />
        </WordSection>
      {/if}

      {#if degrees.length > 0}
        <DegreesSection guides={degrees} />
      {/if}
      {#if page.degrees?.comparative}
        <WordSection title="Comparative">
          <ParadigmTable table={page.degrees.comparative} />
        </WordSection>
      {/if}
      {#if page.degrees?.superlative}
        <WordSection title="Superlative">
          <ParadigmTable table={page.degrees.superlative} />
        </WordSection>
      {/if}

      {#if rankedDefinitions.length > 0}
        <WordSection title="Definition">
          {#each rankedDefinitions as item (item.rank)}
            <p class="sense">{item.text}</p>
          {/each}
        </WordSection>
      {/if}

      {#if setPhrases.length > 0}
        <WordSection title="Set phrases">
          <SetPhraseList phrases={setPhrases} currentKey={page.word.key} />
        </WordSection>
      {/if}

      {#if illustrated.length > 0}
        <WordSection title="In use">
          {#each illustrated as item (item.rank)}
            <div class="usage-group">
              <p class="usage-sense">{item.text}</p>
              <ul class="usage-examples">
                {#each item.examples as example, index (index)}
                  <li>
                    <p class="usage-latin" lang="la">{example.latin}</p>
                    {#if example.english}
                      <p class="usage-english">{example.english}</p>
                    {/if}
                  </li>
                {/each}
              </ul>
            </div>
          {/each}
        </WordSection>
      {/if}

      {#if page.plural}
        <PluralSection headword={page.word.headword} plural={page.plural} />
      {/if}

      {#if page.government}
        <GovernmentSection headword={page.word.headword} government={page.government} />
      {/if}

      {#if page.customSentence}
        <WordSection title="Sentence">
          <p class="latin" lang="la">{page.customSentence.latin}</p>
          <p class="english">{page.customSentence.english}</p>
        </WordSection>
      {/if}

      {#if page.origin}
        <OriginSection origin={page.origin} />
      {/if}

      {#if page.lewisShort.length > 0 && !onlyPlaceSenses(page.reference, page.lewisShort)}
        <WordSection title="Lewis & Short">
          {#if page.lewisShortHeader}
            <p class="senses-header">{page.lewisShortHeader}</p>
          {/if}
          {@render senseList(page.lewisShort)}
        </WordSection>
      {/if}
    {/if}

    <p class="credit">
      Photograph: Roman Forum, through the Arch of Septimius Severus,
      <a
        href="https://commons.wikimedia.org/wiki/File:Forum_Romanum_through_Arch_of_Septimius_Severus_Forum_Romanum_Rome.jpg"
      >
        Jebulon
      </a>
      (CC0).
    </p>
  </article>
</main>

<style>
  .detail {
    position: relative;
    min-height: calc(100vh - 3.25rem);
    padding: 1rem 1.25rem 3rem;
  }

  .top-strip {
    position: relative;
    z-index: 2;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.6rem 0.9rem;
    max-width: 40rem;
    margin: 0 auto 1.25rem;
    padding: 0.6rem 0.75rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--sheet);
    box-shadow: var(--shadow);
  }

  .lookup {
    flex: 1 1 16rem;
    min-width: 0;
  }

  .back-search {
    flex: 0 0 auto;
    display: inline-flex;
    align-items: center;
    padding: 0.35rem 0.65rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--sheet);
    font-family: var(--display);
    font-size: 0.72rem;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    text-decoration: none;
    color: var(--accent);
  }

  .back-search:hover {
    color: var(--ink);
    border-color: var(--rule);
  }

  .ground {
    object-position: center 40%;
  }

  .card {
    position: relative;
    z-index: 1;
    max-width: 40rem;
    margin: 0 auto;
    padding: 1.7rem 1.75rem 1.3rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    outline: 1px solid var(--line);
    outline-offset: -5px;
    background: var(--sheet);
    box-shadow: var(--shadow);
  }

  .where,
  .meta,
  .note,
  .english,
  .credit,
  .senses {
    color: var(--muted);
  }

  .where {
    margin: 0 0 0.5rem;
    text-align: center;
    font-family: var(--display);
    font-size: 0.72rem;
    letter-spacing: 0.18em;
  }

  h1 {
    margin: 0;
    font-size: clamp(1.9rem, 6.5vw, 2.4rem);
    text-align: center;
    letter-spacing: 0.05em;
  }

  .meta,
  .def {
    margin: 0.15rem 0 0;
    text-align: center;
  }

  .meta {
    font-size: 0.95rem;
  }

  .usage-group + .usage-group {
    margin-top: 0.9rem;
  }

  .usage-sense {
    margin: 0 0 0.3rem;
    font-size: 0.85rem;
    color: var(--muted);
  }

  .usage-examples {
    margin: 0;
    padding: 0 0 0 0.9rem;
    list-style: none;
    border-left: 2px solid var(--line);
    display: grid;
    gap: 0.5rem;
  }

  .usage-latin {
    margin: 0;
    font-size: 1.02rem;
    font-style: italic;
  }

  .usage-english {
    margin: 0.1rem 0 0;
    font-size: 0.9rem;
    color: var(--muted);
  }

  .gloss-block {
    margin-top: 0.4rem;
  }

  .def {
    margin: 0;
    font-size: 1.15rem;
  }

  .gloss-icon {
    display: flex;
    justify-content: center;
    margin-top: 0.65rem;
    color: var(--accent);
  }

  .gloss-icon :global(.word-gloss-icon) {
    display: block;
  }

  .gloss-block::after {
    content: "";
    display: block;
    width: 4rem;
    margin: 1rem auto 0;
    border-top: 1px solid var(--rule);
  }

  .latin {
    margin: 0;
    font-size: 1.15rem;
  }

  .english,
  .note,
  .sense {
    margin: 0.2rem 0 0;
  }

  .sense + .sense {
    margin-top: 0.55rem;
  }

  .senses {
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: 0.95rem;
    line-height: 1.45;
  }

  .senses-header {
    margin: 0;
    color: var(--muted);
    font-size: 0.95rem;
    line-height: 1.45;
  }

  .senses ul {
    margin: 0.2rem 0 0.2rem 1rem;
    padding: 0;
    list-style: none;
  }

  .senses p {
    margin: 0.35rem 0 0;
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
