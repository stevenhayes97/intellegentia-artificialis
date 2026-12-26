<script lang="ts">
  import forum from "./assets/forum-romanum-columns.jpg";
  import { ApiError, fetchWord, type GovernedCase, type GovernmentUsage, type SenseNode, type WordPage } from "./api";
  import { formatConjugationRoman, wordMetaParts } from "./speech-type";
  import { degreeGuides, loadAdjectiveExamples } from "./adjective-degrees";
  import type { AdjectiveExamples } from "./adjective-examples";
  import DegreesSection from "./DegreesSection.svelte";
  import PrincipalLine from "./PrincipalLine.svelte";
  import OriginSection from "./OriginSection.svelte";
  import ParadigmTable from "./ParadigmTable.svelte";
  import PronunciationCadence from "./PronunciationCadence.svelte";
  import { prepositionSpellingGuide } from "./preposition-spelling";
  import { pronunciationSourceLabel, stressSyllableLabel } from "./pronunciation";
  import { readSearchReturn, searchReturnHash } from "./search-return";
  import DictionarySearchBar from "./DictionarySearchBar.svelte";
  import { searchWords } from "./api";
  import { submitDictionarySearch } from "./search-route";
  import { onlyPlaceSenses, referenceHref, referenceNote, referenceTag, spuriousSource } from "./entry-reference";
  import { loadSearchOptions, type PartOfSpeechFilter, type SearchLanguage } from "./search-language";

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
  let error = $state("");
  let notFound = $state(false);
  let loading = $state(true);

  $effect(() => {
    const key = wordKey;
    lookupQuery = "";
    let cancelled = false;
    loading = true;
    error = "";
    notFound = false;
    page = null;
    fetchWord(key)
      .then(async (result) => {
        // Wait for the example sentences so they don't change under the reader.
        const examples = result.degrees ? await loadAdjectiveExamples(result.word.key) : null;
        if (cancelled) return;
        adjectiveExamples = examples;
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
  const government = $derived(page?.government ?? null);
  const degrees = $derived(degreeGuides(page?.degrees ?? null, adjectiveExamples));
  const plural = $derived(page?.plural ?? null);
  const pluralExamples = $derived(plural?.forms.flatMap((form) => (form.example ? [form.example] : [])) ?? []);

  const USAGE_LABELS: Record<GovernmentUsage, string> = {
    common: "usual",
    rare: "rare",
    poetic: "poetic",
    "ante-classical": "early Latin",
    "post-classical": "late Latin",
  };

  const CASE_ABBREVIATIONS: Record<GovernedCase, string> = {
    nominative: "nom.",
    genitive: "gen.",
    dative: "dat.",
    accusative: "acc.",
    ablative: "abl.",
  };

  const searchReturn = $derived(searchReturnHash());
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
      <a class="back-search" href={searchReturn} aria-label={searchReturnLabel}>← Back to search</a>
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
          <a href={`#search/${encodeURIComponent(wordKey)}`}>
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
          {#each metaParts as part, index (part.label)}{#if index > 0}{" · "}{/if}{part.label}{#if part.numeral}{" "}<span
                class="numeral"
              >
                {part.numeral}
              </span>{/if}{/each}
        </p>
      {/if}

      {#if page.reference}
        {@const reference = page.reference}
        {@const note = referenceNote(reference, {
          hasOwnDefinition: page.customDefinition.length > 0,
          hasSenses: page.lewisShort.length > 0,
        })}
        {@const href = referenceHref(reference)}
        {@const source = spuriousSource(reference)}
        <p class="reference-note" class:spurious={reference.relation === "spurious"} role="note">
          <span class="reference-note-label">
            {page.customDefinition.length > 0 && reference.relation !== "spurious"
              ? "Lewis & Short"
              : referenceTag(reference).label}
          </span>
          {note.before}{#if reference.target}{#if href}<a lang="la" {href}>{reference.target}</a>{:else}<span lang="la">
                {reference.target}
              </span>{/if}{/if}{note.after}
          {#if source}
            <span class="reference-source">
              <span class="reference-source-label">Lewis &amp; Short:</span> <span lang="la">{source}</span>
            </span>
          {/if}
        </p>
      {/if}

      {#if prepositionSpelling}
        <section class="prep-spelling">
          <h2>Spelling before the next word</h2>
          <p class="prep-spelling-intro">{prepositionSpelling.intro}</p>
          <div class="table-wrap">
            <table class="prep-spelling-table">
              <thead>
                <tr>
                  <th scope="col">When the next word begins with</th>
                  <th scope="col">Write</th>
                  <th scope="col">Example</th>
                </tr>
              </thead>
              <tbody>
                {#each prepositionSpelling.rows as row (row.context)}
                  <tr>
                    <th scope="row">{row.context}</th>
                    <td lang="la" class="prep-form">{row.form}</td>
                    <td>
                      <span lang="la">{row.exampleLatin}</span>
                      <span class="prep-example-gloss">({row.exampleEnglish})</span>
                    </td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
          {#if prepositionSpelling.extraNote}
            <p class="prep-spelling-note">{prepositionSpelling.extraNote}</p>
          {/if}
        </section>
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
        {@const guide = page.pronunciation}
        {@const stressLabel = stressSyllableLabel(guide.stressSyllable, guide.syllableCount)}
        <section class="pronunciation">
          <h2>Pronunciation</h2>
          <p class="scheme">Classical restored Latin (Allen, <cite>Vox Latina</cite>)</p>
          <dl class="pron-guide">
            <div class="syllables-row">
              <dt>Syllables</dt>
              <dd>
                <PronunciationCadence {guide} />
                <p class="cadence-note">
                  Bold and a tall bar mark the stressed syllable. A wavy underline and a wide bar mark a long vowel,
                  held about twice as long as a short one. Tap to step through the rhythm.
                </p>
              </dd>
            </div>
            {#if stressLabel}
              <div>
                <dt>Stress</dt>
                <dd><span class="numeral">{stressLabel}</span> syllable</dd>
              </div>
            {/if}
            <div>
              <dt>IPA</dt>
              <dd class="ipa">{guide.ipa}</dd>
            </div>
            <div>
              <dt>Simplified</dt>
              <dd class="simplified">{guide.simplified}</dd>
            </div>
            <div>
              <dt>Based on</dt>
              <dd>{pronunciationSourceLabel(guide.source)}</dd>
            </div>
          </dl>
          {#if !guide.stressCertain}
            <p class="stress-note">
              The penult’s vowel length is not marked in Lewis &amp; Short; the accent shown assumes a short penult.
            </p>
          {/if}
          {#if guide.source === "entry_key"}
            <p class="stress-note">
              Vowel quantities were not available for this entry; pronunciation follows the dictionary key only.
            </p>
          {/if}
        </section>
      {/if}

      {#if page.table}
        <section>
          <h2>{page.table.kind === "declension" ? "Declension" : "Conjugation"}</h2>
          <ParadigmTable table={page.table} />
        </section>
      {/if}

      {#if degrees.length > 0}
        <DegreesSection guides={degrees} />
      {/if}
      {#if page.degrees?.comparative}
        <section>
          <h2>Comparative</h2>
          <ParadigmTable table={page.degrees.comparative} />
        </section>
      {/if}
      {#if page.degrees?.superlative}
        <section>
          <h2>Superlative</h2>
          <ParadigmTable table={page.degrees.superlative} />
        </section>
      {/if}

      {#if rankedDefinitions.length > 0}
        <section>
          <h2>Definition</h2>
          {#each rankedDefinitions as item (item.rank)}
            <p class="sense">{item.text}</p>
          {/each}
        </section>
      {/if}

      {#if illustrated.length > 0}
        <section class="usage">
          <h2>In use</h2>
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
        </section>
      {/if}

      {#if plural}
        <section class="plural">
          <h2>In the plural</h2>
          <div class="number-contrast">
            {#if plural.singular}
              <p class="number-row">
                <span class="number-label">Singular</span>
                <span class="number-form" lang="la">{page.word.headword}</span>
                <span class="number-meaning">{plural.singular}</span>
              </p>
            {/if}
            {#each plural.forms as form (form.plural)}
              <p class="number-row">
                <span class="number-label">Plural</span>
                <span class="number-form" lang="la">{form.plural}</span>
                <span class="number-meaning">{form.meaning}</span>
              </p>
            {/each}
          </div>
          {#if pluralExamples.length > 0}
            <h3 class="government-subhead">{pluralExamples.length === 1 ? "Example" : "Examples"}</h3>
            <ol class="case-examples">
              {#each pluralExamples as example, index (index)}
                <li>
                  <p class="case-example-latin" lang="la">
                    {#each example.segments as segment, segmentIndex (segmentIndex)}{#if segment.marked}<span
                          class="plural-word"
                        >
                          {segment.text}
                        </span>{:else}{segment.text}{/if}{/each}
                  </p>
                  <p class="case-example-english">{example.english}</p>
                </li>
              {/each}
            </ol>
          {/if}
          {#if plural.note}
            <p class="government-note"><span class="government-note-label">Note</span> {plural.note}</p>
          {/if}
        </section>
      {/if}

      {#if government}
        <section class="government">
          <h2>{government.source === "curated" ? "Case usage" : "Constructions in Lewis & Short"}</h2>
          <div class="construction">
            {#if government.patterns.length === 0}
              <p class="construction-row">
                <span class="construction-verb" lang="la">{page.word.headword}</span>
                <span class="construction-role construction-none">takes no direct object</span>
              </p>
            {/if}
            {#each government.patterns as pattern, index (index)}
              <p class="construction-row">
                <span class="construction-verb" lang="la" aria-hidden={index > 0}>
                  {index === 0 ? page.word.headword : ""}
                </span>
                <span class="construction-case">
                  <span class="construction-plus" aria-hidden="true">+</span>
                  {#each pattern.cases as governed, caseIndex (governed)}
                    {#if caseIndex > 0}<span class="case-or">or</span>{/if}
                    <span class="case-tag case-{governed}">{governed}</span>
                  {/each}
                </span>
                {#if pattern.role || pattern.usage}
                  <span class="construction-role">
                    {pattern.role}{#if pattern.usage}{#if pattern.role}{" "}{/if}<span class="case-usage">
                        ({USAGE_LABELS[pattern.usage]})
                      </span>{/if}
                  </span>
                {/if}
              </p>
            {/each}
          </div>
          {#if government.examples.length > 0}
            <h3 class="government-subhead">{government.examples.length === 1 ? "Example" : "Examples"}</h3>
            <ol class="case-examples">
              {#each government.examples as example, index (index)}
                <li>
                  <p class="case-example-latin" lang="la">
                    {#each example.segments as segment, segmentIndex (segmentIndex)}{#if segment.case}<span
                          class="governed"
                          title={segment.case}
                        >
                          <span class="governed-word">{segment.text}</span><span
                            class="governed-label"
                            aria-label={segment.case}
                          >
                            {CASE_ABBREVIATIONS[segment.case]}
                          </span>
                        </span>{:else}{segment.text}{/if}{/each}
                  </p>
                  <p class="case-example-english">{example.english}</p>
                </li>
              {/each}
            </ol>
          {/if}
          {#if government.note}
            <p class="government-note"><span class="government-note-label">Note</span> {government.note}</p>
          {/if}
        </section>
      {/if}

      {#if page.customSentence}
        <section>
          <h2>Sentence</h2>
          <p class="latin" lang="la">{page.customSentence.latin}</p>
          <p class="english">{page.customSentence.english}</p>
        </section>
      {/if}

      {#if page.origin}
        <OriginSection origin={page.origin} />
      {/if}

      {#if page.lewisShort.length > 0 && !onlyPlaceSenses(page.reference, page.lewisShort)}
        <section>
          <h2>Lewis &amp; Short</h2>
          {#if page.lewisShortHeader}
            <p class="senses-header">{page.lewisShortHeader}</p>
          {/if}
          {@render senseList(page.lewisShort)}
        </section>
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
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: center 40%;
  }

  .card {
    position: relative;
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

  :global(.principal) {
    margin: 0.15rem 0 0;
    text-align: center;
  }

  .meta {
    font-size: 0.95rem;
  }

  .prep-spelling-intro,
  .prep-spelling-note {
    margin: 0 0 0.65rem;
    font-size: 0.9rem;
    line-height: 1.45;
    color: var(--muted);
  }

  .prep-spelling-note {
    margin-top: 0.65rem;
    margin-bottom: 0;
    font-size: 0.85rem;
  }

  .prep-spelling-table .prep-form {
    font-size: 1.05rem;
    letter-spacing: 0.04em;
  }

  .prep-example-gloss {
    display: block;
    margin-top: 0.1rem;
    font-size: 0.88rem;
    color: var(--muted);
  }

  .construction {
    display: grid;
    grid-template-columns: auto auto 1fr;
    gap: 0.3rem 0.6rem;
    align-items: baseline;
    padding: 0.6rem 0.8rem;
    border-left: 3px solid var(--accent);
    background: color-mix(in srgb, var(--accent) 5%, transparent);
  }

  .construction-row {
    display: contents;
  }

  .construction-verb {
    font-size: 1.1rem;
    font-weight: 600;
  }

  .construction-case {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0.3rem;
    white-space: nowrap;
  }

  .construction-plus {
    color: var(--muted);
  }

  .case-tag {
    font-family: var(--display);
    font-size: 0.72rem;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--accent);
  }

  .case-or {
    font-size: 0.8rem;
    color: var(--muted);
  }

  .construction-role {
    font-size: 0.95rem;
  }

  .construction-none {
    grid-column: 2 / -1;
  }

  .case-usage {
    color: var(--muted);
  }

  .government-subhead {
    margin: 1rem 0 0.4rem;
    font-family: var(--display);
    font-size: 0.7rem;
    font-weight: normal;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: var(--muted);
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

  .case-examples {
    margin: 0;
    padding-left: 1.6rem;
    display: grid;
    gap: 0.7rem;
  }

  .case-examples li::marker {
    color: var(--muted);
    font-size: 0.9rem;
  }

  .case-example-latin {
    margin: 0;
    font-size: 1.08rem;
    font-style: italic;
    line-height: 2;
  }

  .governed {
    display: inline-flex;
    flex-direction: column;
    align-items: center;
    line-height: 1.15;
    vertical-align: top;
    padding-top: 0.2rem;
  }

  .governed-word {
    font-weight: 600;
    color: var(--accent);
    border-bottom: 1px solid currentColor;
  }

  .governed-label {
    font-family: var(--display);
    font-size: 0.62rem;
    font-style: normal;
    letter-spacing: 0.08em;
    color: var(--muted);
  }

  .case-example-english {
    margin: 0.1rem 0 0;
    font-size: 0.9rem;
    color: var(--muted);
  }

  .government-note {
    margin: 0.75rem 0 0;
    font-size: 0.88rem;
    line-height: 1.45;
    color: var(--muted);
  }

  .reference-note {
    margin: 0.75rem 0 1rem;
    padding: 0.6rem 0.8rem;
    border-left: 3px solid var(--accent);
    background: var(--sheet);
    line-height: 1.5;
  }

  .reference-note.spurious {
    border-left-style: dashed;
  }

  .reference-note a {
    color: var(--accent);
    text-decoration: underline;
    text-decoration-thickness: 1px;
    text-decoration-color: var(--rule);
    text-underline-offset: 0.2em;
  }

  .reference-note a:hover {
    color: var(--ink);
    text-decoration-color: var(--ink);
  }

  .reference-source {
    display: block;
    margin-top: 0.4rem;
    color: var(--muted);
    font-size: 0.95em;
  }

  .reference-source-label {
    font-style: italic;
  }

  .reference-note-label {
    display: block;
    margin-bottom: 0.2rem;
    font-family: var(--display);
    font-size: 0.68rem;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--accent);
  }

  .government-note-label {
    margin-right: 0.3rem;
    font-family: var(--display);
    font-size: 0.68rem;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--accent);
  }

  @media (max-width: 30rem) {
    .construction {
      grid-template-columns: auto 1fr;
    }

    .construction-role {
      grid-column: 2;
    }
  }

  .number-contrast {
    display: grid;
    grid-template-columns: auto auto 1fr;
    gap: 0.35rem 0.75rem;
    align-items: baseline;
    padding: 0.6rem 0.8rem;
    border-left: 3px solid var(--accent);
    background: color-mix(in srgb, var(--accent) 5%, transparent);
  }

  .number-row {
    display: contents;
  }

  .number-label {
    font-family: var(--display);
    font-size: 0.68rem;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--muted);
  }

  .number-form {
    font-size: 1.1rem;
    font-weight: 600;
  }

  .number-meaning {
    font-size: 0.95rem;
  }

  .plural-word {
    font-weight: 600;
    color: var(--accent);
    border-bottom: 1px solid currentColor;
  }

  @media (max-width: 30rem) {
    .number-contrast {
      grid-template-columns: auto 1fr;
    }

    .number-meaning {
      grid-column: 2;
    }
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

  section {
    margin-top: 1.4rem;
  }

  h2 {
    margin: 0 0 0.6rem;
    padding-bottom: 0.35rem;
    border-bottom: 1px solid var(--rule);
    font-size: 0.78rem;
    letter-spacing: 0.16em;
    color: var(--muted);
  }

  .scheme {
    margin: 0 0 0.75rem;
    font-size: 0.88rem;
    color: var(--muted);
    line-height: 1.4;
  }

  .scheme cite {
    font-style: normal;
  }

  .pron-guide {
    margin: 0;
    display: grid;
    gap: 0.55rem;
    font-size: 0.95rem;
  }

  .pron-guide div {
    display: grid;
    grid-template-columns: 5.5rem 1fr;
    gap: 0.35rem 0.75rem;
    align-items: baseline;
  }

  .pron-guide dt {
    margin: 0;
    font-family: var(--display);
    font-size: 0.68rem;
    letter-spacing: 0.12em;
    color: var(--muted);
  }

  .pron-guide dd {
    margin: 0;
  }

  .syllables-row dd {
    min-width: 0;
  }

  .cadence-note {
    margin: 0.45rem 0 0;
    font-size: 0.82rem;
    line-height: 1.4;
    color: var(--muted);
  }

  .ipa {
    font-family: var(--latin, "Charis SIL", "Gentium Plus", "Times New Roman", serif);
    font-size: 1.05rem;
  }

  .simplified {
    font-variant: small-caps;
    letter-spacing: 0.04em;
  }

  .stress-note {
    margin: 0.65rem 0 0;
    font-size: 0.85rem;
    line-height: 1.45;
    color: var(--muted);
  }

  .table-wrap {
    overflow-x: auto;
  }

  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.95rem;
  }

  th,
  td {
    padding: 0.24rem 0.45rem 0.24rem 0;
    text-align: left;
    font-weight: normal;
  }

  thead th {
    padding-bottom: 0.35rem;
    border-bottom: 1px solid var(--rule);
    font-family: var(--display);
    font-size: 0.68rem;
    letter-spacing: 0.14em;
    color: var(--muted);
  }

  th[scope="row"] {
    color: var(--muted);
  }

  tbody tr + tr th,
  tbody tr + tr td {
    border-top: 1px solid var(--line);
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
