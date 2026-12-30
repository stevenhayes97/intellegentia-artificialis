<!-- Looks up a word of the sentence being translated, without leaving the page. -->
<script lang="ts">
  import { tick } from "svelte";
  import { lookupCuratedWord, type CuratedLookup, type CuratedLookupWord, type Sentence, type WordMatch } from "./api";
  import Button from "./Button.svelte";
  import MetaParts from "./MetaParts.svelte";
  import PrincipalLine from "./PrincipalLine.svelte";
  import { formatConjugationRoman, formatSpeechType, wordMetaParts } from "./speech-type";
  import { wordHref } from "./page-links";

  let { sentence }: { sentence: Sentence } = $props();

  let query = $state("");
  let busy = $state(false);
  let result = $state<CuratedLookup | null>(null);
  let error = $state("");
  /** The entry chosen when several words match. */
  let pickedKey = $state<string | null>(null);
  let input = $state<HTMLInputElement>();

  const canClear = $derived(!busy && (query.trim().length > 0 || result !== null || error.length > 0));

  async function clearLookup() {
    query = "";
    result = null;
    error = "";
    pickedKey = null;
    await tick();
    input?.focus();
  }

  function hasChoices(lookup: CuratedLookup): boolean {
    return lookup.matches.length > 1 && lookup.matches.some((match) => match.key !== lookup.word?.key);
  }

  async function submitLookup(event: SubmitEvent) {
    event.preventDefault();
    error = "";
    pickedKey = null;
    const word = query.trim();
    if (!word) {
      result = null;
      return;
    }
    busy = true;
    try {
      // The Latin answer key tells apart the Latin words that one English word can mean.
      result = await lookupCuratedWord(
        word,
        sentence.sourceLanguage === "en"
          ? { mode: "english", context: sentence.referenceTranslation }
          : { mode: "dictionary" },
      );
      pickedKey = result.word?.key ?? null;
    } catch (err) {
      result = null;
      error = err instanceof Error ? err.message : "Could not look up that word.";
    } finally {
      busy = false;
    }
  }

  function chooseMatch(match: WordMatch) {
    if (!result) return;
    pickedKey = match.key;
    if (result.word?.key === match.key && result.word.definitions.length > 0) return;
    // Selected at once; its glosses follow when they load.
    result = { ...result, word: withoutDefinitions(match) };
    void loadDefinitions(match.key);
  }

  function withoutDefinitions({ gloss: _gloss, reference: _reference, ...match }: WordMatch): CuratedLookupWord {
    return { ...match, definitions: [], principal: null, principalHighlight: null, alsoPartOfSpeech: null };
  }

  async function loadDefinitions(key: string) {
    busy = true;
    try {
      const picked = await lookupCuratedWord(key, { mode: "dictionary" });
      if (pickedKey !== key || !result || !picked.word) return;
      result = { ...result, word: picked.word };
    } catch {
      // The chosen row stays selected, without its glosses.
    } finally {
      busy = false;
    }
  }
</script>

{#snippet wordCard(word: CuratedLookupWord)}
  {@const metaParts = wordMetaParts(word)}
  <div class="word-lookup-result">
    <p class="word-lookup-head">
      <a lang="la" href={wordHref(word.key)} target="_blank" rel="noopener">
        {word.headword}
      </a>
    </p>
    {#if word.principal}
      <PrincipalLine
        principal={word.principal}
        highlight={word.principalHighlight}
        conjugationRoman={word.conjugation != null ? formatConjugationRoman(word.conjugation) : null}
      />
    {/if}
    {#if metaParts.length > 0}
      <p class="word-lookup-meta">
        <MetaParts parts={metaParts} />
      </p>
    {/if}
    <ul>
      {#each word.definitions as def (def.rank)}
        <li>{def.text}</li>
      {/each}
    </ul>
  </div>
{/snippet}

<section class="word-lookup" aria-label="Word lookup">
  <div class="word-lookup-top">
    <h2 class="word-lookup-title">Word lookup</h2>
    {#if canClear}
      <Button
        type="button"
        secondary
        small
        onclick={() => void clearLookup()}
        aria-label="Clear word lookup and hide results"
      >
        Clear lookup
      </Button>
    {/if}
  </div>
  <form class="word-lookup-form" onsubmit={submitLookup}>
    <label class="visually-hidden" for="word-lookup">Latin or English word</label>
    <input
      id="word-lookup"
      type="text"
      bind:this={input}
      bind:value={query}
      disabled={busy}
      maxlength="80"
      autocomplete="off"
      autocapitalize="off"
      autocorrect="off"
      spellcheck={false}
      writingsuggestions={false}
      lang={sentence.sourceLanguage === "la" ? "la" : "en"}
      placeholder={sentence.sourceLanguage === "la"
        ? "Type a word from the sentence"
        : "Type an English word from the sentence"}
    />
    <Button type="submit" secondary disabled={busy || query.trim().length === 0}>
      {busy ? "Looking…" : "Look up"}
    </Button>
  </form>
  {#if error}
    <p class="word-lookup-note">{error}</p>
  {:else if result?.stopword}
    <p class="word-lookup-note">
      Latin has no separate word for that. It is shown by a word ending (case) or left out.
    </p>
  {:else if result && hasChoices(result)}
    <p class="word-lookup-note">Several Latin words match. Choose the one you need.</p>
    <div class="word-lookup-choices">
      <table>
        <thead>
          <tr>
            <th scope="col">Latin</th>
            <th scope="col">Definition</th>
            <th scope="col">Part of speech</th>
          </tr>
        </thead>
        <tbody>
          {#each result.matches as match (match.key)}
            <tr class:selected={pickedKey === match.key}>
              <td>
                <button
                  type="button"
                  class="word-lookup-pick"
                  lang="la"
                  disabled={busy}
                  onclick={() => chooseMatch(match)}
                >
                  {match.headword}
                </button>
              </td>
              <td>{match.gloss ?? "-"}</td>
              <td>{formatSpeechType(match)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
    {#if result.word && result.word.definitions.length > 0}
      {@render wordCard(result.word)}
    {/if}
  {:else if result?.word}
    {@render wordCard(result.word)}
  {:else if result && query.trim().length > 0 && !busy}
    <p class="word-lookup-note">No custom definition for that word.</p>
  {/if}
</section>

<style>
  .visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }

  .word-lookup {
    margin: 0.75rem 0 1rem;
    padding: 0.9rem 1rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: color-mix(in srgb, var(--card) 92%, transparent);
  }

  .word-lookup-top {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem 0.75rem;
    margin-bottom: 0.65rem;
  }

  .word-lookup-title {
    margin: 0;
    font-size: 0.95rem;
    font-weight: 600;
    letter-spacing: 0.02em;
  }

  @media (max-width: 520px) {
    .word-lookup-top {
      flex-direction: column;
      align-items: stretch;
    }
  }

  .word-lookup-form {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    align-items: stretch;
  }

  input {
    flex: 1 1 12rem;
    width: 100%;
    min-width: 0;
    padding: 0.55rem 0.8rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background-color: var(--card);
    color: var(--ink);
  }

  input:focus-visible {
    border-color: var(--accent);
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }

  .word-lookup-head {
    margin: 0.75rem 0 0.35rem;
    font-family: var(--display);
    font-size: 1.05rem;
    letter-spacing: 0.04em;
  }

  .word-lookup-result :global(.principal) {
    margin: 0 0 0.1rem;
    text-align: left;
  }

  .word-lookup-meta {
    margin: 0 0 0.25rem;
    color: var(--muted);
    font-size: 0.95rem;
  }

  .word-lookup-head a {
    color: var(--accent);
    text-decoration: none;
  }

  .word-lookup-head a:hover {
    text-decoration: underline;
  }

  .word-lookup-note {
    margin: 0.65rem 0 0;
    color: var(--muted);
    font-size: 0.95rem;
  }

  .word-lookup-result ul {
    margin: 0.25rem 0 0;
    padding-left: 1.2rem;
    color: var(--ink);
  }

  .word-lookup-choices {
    overflow-x: auto;
    margin-top: 0.5rem;
  }

  .word-lookup-choices table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.92rem;
  }

  .word-lookup-choices th,
  .word-lookup-choices td {
    padding: 0.35rem 0.45rem;
    text-align: left;
    border-bottom: 1px solid var(--line);
    vertical-align: top;
  }

  .word-lookup-choices tr.selected td {
    background: color-mix(in srgb, var(--accent) 12%, transparent);
  }

  .word-lookup-pick {
    min-height: 2.75rem;
    padding: 0;
    border: none;
    border-radius: var(--radius);
    background: none;
    color: var(--accent);
    font-family: var(--display);
    font-size: 1rem;
    letter-spacing: 0.12em;
    text-decoration: underline;
    text-underline-offset: 0.12em;
    cursor: pointer;
  }

  .word-lookup-pick:hover:not(:disabled) {
    color: var(--ink);
  }

  .word-lookup-pick:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }

  .word-lookup-pick:disabled {
    opacity: 0.6;
    cursor: wait;
  }
</style>
