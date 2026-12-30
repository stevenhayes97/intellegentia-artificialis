<!-- The search form of the Home and Dictionary pages, with suggestions as the reader types. -->
<script lang="ts">
  import { onDestroy } from "svelte";
  import { searchWords, suggestWords, type WordMatch } from "./api";
  import DictionarySearchBar from "./DictionarySearchBar.svelte";
  import { submitDictionarySearch } from "./search-route";
  import {
    loadSearchOptions,
    type PartOfSpeechFilter,
    type SearchLanguage,
    type SearchOptions,
  } from "./search-language";
  import { SUGGEST_PAUSE_MS, createKeystrokePause } from "./suggest-pause";
  import { wordHref } from "./page-links";
  import { keepForBack, keptForBack } from "./keep-for-back";

  let { inputId }: { inputId: string } = $props();

  type KeptLookup = { query: string; options: SearchOptions; matches: WordMatch[]; settledQuery: string };
  const kept = keptForBack<KeptLookup>("lookup");
  let query = $state(kept?.query ?? "");
  const initialOptions = kept?.options ?? loadSearchOptions();
  let searchLanguage = $state<SearchLanguage>(initialOptions.language);
  let partsOfSpeech = $state<PartOfSpeechFilter[]>(initialOptions.partsOfSpeech);
  let matches = $state<WordMatch[]>(kept?.matches ?? []);
  let settledQuery = $state(kept?.settledQuery ?? "");
  keepForBack<KeptLookup>("lookup", () => ({
    query,
    options: { language: searchLanguage, partsOfSpeech },
    matches,
    settledQuery,
  }));
  let suggesting = $state(false);
  let suggestError = $state("");
  /** Bumped by every new question, so a slow answer to an earlier one is dropped. */
  let requestId = 0;
  const pause = createKeystrokePause(SUGGEST_PAUSE_MS);

  const nothingFound = $derived(settledQuery === query && query.trim() !== "" && matches.length === 0 && !suggesting);

  function onSearch(event: SubmitEvent) {
    event.preventDefault();
    void submitDictionarySearch(query, (trimmed) => searchWords(trimmed, searchLanguage, partsOfSpeech));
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
      const result = await suggestWords(current, searchLanguage, partsOfSpeech);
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

  /** A new language or part-of-speech filter asks again at once, without waiting for typing to stop. */
  function onFilterChange() {
    const current = query.trim();
    if (!current) return;
    requestId += 1;
    void loadSuggestions(current, requestId);
  }

  onDestroy(() => pause.cancel());
</script>

<form onsubmit={onSearch}>
  <DictionarySearchBar
    {inputId}
    bind:query
    bind:language={searchLanguage}
    bind:partsOfSpeech
    oninput={onQueryInput}
    onlanguagechange={onFilterChange}
  />
</form>

<div class="matches" aria-live="polite">
  {#if suggestError}
    <p class="match-msg">{suggestError}</p>
  {:else if nothingFound}
    <p class="match-msg">
      {#if searchLanguage === "english"}
        No matching English definitions yet. Submit the search for the full list.
      {:else if searchLanguage === "latin"}
        No matching Latin words. Submit the search for the full list.
      {:else}
        No matching Latin words. Submit the search to look through English meanings too.
      {/if}
    </p>
  {:else if matches.length > 0}
    <ul>
      {#each matches as match (match.key)}
        <li>
          <a href={wordHref(match.key)}>
            <span class="lemma" lang="la">{match.headword}</span>
            {#if match.gloss}<span class="match-gloss">{match.gloss}</span>{/if}
          </a>
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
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
    color: var(--muted);
    margin: 0;
    line-height: 1.45;
  }

  a:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
</style>
