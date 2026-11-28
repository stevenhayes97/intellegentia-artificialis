<script lang="ts">
  import {
    PART_OF_SPEECH_OPTIONS,
    SEARCH_LANGUAGE_OPTIONS,
    normalizePartsOfSpeech,
    savePartsOfSpeech,
    saveSearchLanguage,
    supportsPartOfSpeechFilter,
    type PartOfSpeechFilter,
    type SearchLanguage,
  } from "./search-language.ts";

  let {
    inputId,
    query = $bindable(""),
    language = $bindable<SearchLanguage>("both"),
    partsOfSpeech = $bindable<PartOfSpeechFilter[]>([]),
    labelMargin = "normal",
    oninput,
    onlanguagechange,
  }: {
    inputId: string;
    query?: string;
    language?: SearchLanguage;
    /** Part-of-speech filter for English or Latin search; empty means every part of speech. */
    partsOfSpeech?: PartOfSpeechFilter[];
    /** Extra top margin on the label (used on the results page). */
    labelMargin?: "normal" | "results";
    oninput?: (event: Event) => void;
    /** Called when the language or the part-of-speech filter changes. */
    onlanguagechange?: () => void;
  } = $props();

  let advancedOpen = $state(false);

  function toggleAdvanced() {
    advancedOpen = !advancedOpen;
  }

  function onLanguageChange(event: Event) {
    // The listener sits on the radiogroup, so read the radio from `target`, not `currentTarget`.
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || target.type !== "radio") return;
    const next = target.value;
    if (next === "both" || next === "english" || next === "latin") {
      language = next;
      saveSearchLanguage(next);
      onlanguagechange?.();
    }
  }

  function onPartOfSpeechChange(event: Event) {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || target.type !== "checkbox") return;
    const value = target.value as PartOfSpeechFilter;
    const next = target.checked
      ? [...partsOfSpeech, value]
      : partsOfSpeech.filter((item) => item !== value);
    partsOfSpeech = normalizePartsOfSpeech(next);
    savePartsOfSpeech(partsOfSpeech);
    onlanguagechange?.();
  }

  function clearPartsOfSpeech() {
    if (partsOfSpeech.length === 0) return;
    partsOfSpeech = [];
    savePartsOfSpeech(partsOfSpeech);
    onlanguagechange?.();
  }
</script>

<label for={inputId} class:results-label={labelMargin === "results"}>Look up a word</label>
<div class="search">
  <div class="search-row">
    <input
      id={inputId}
      type="search"
      bind:value={query}
      {oninput}
      autocomplete="off"
      spellcheck="false"
      placeholder="Latin or English"
    />
    <button type="submit" class="submit">Search</button>
  </div>
  <button
    type="button"
    class="advanced-toggle"
    aria-expanded={advancedOpen}
    aria-controls="{inputId}-advanced"
    onclick={toggleAdvanced}
  >
    Advanced
  </button>
</div>

{#if advancedOpen}
  <div id="{inputId}-advanced" class="advanced">
    <fieldset class="language-field">
      <legend>Language</legend>
      <div class="language-options" role="radiogroup" aria-label="Search language" onchange={onLanguageChange}>
        {#each SEARCH_LANGUAGE_OPTIONS as option (option.value)}
          <label class="language-option">
            <input type="radio" name="{inputId}-language" value={option.value} checked={language === option.value} />
            {option.label}
          </label>
        {/each}
      </div>
    </fieldset>
    {#if supportsPartOfSpeechFilter(language)}
      <fieldset class="pos-field">
        <legend>Part of speech</legend>
        <p class="pos-hint">
          {partsOfSpeech.length === 0 ? "Showing every part of speech." : "Showing only the checked types."}
        </p>
        <div class="language-options" role="group" aria-label="Part of speech" onchange={onPartOfSpeechChange}>
          {#each PART_OF_SPEECH_OPTIONS as option (option.value)}
            <label class="language-option">
              <input
                type="checkbox"
                name="{inputId}-pos"
                value={option.value}
                checked={partsOfSpeech.includes(option.value)}
              />
              {option.label}
            </label>
          {/each}
        </div>
        {#if partsOfSpeech.length > 0}
          <button type="button" class="pos-clear" onclick={clearPartsOfSpeech}>Clear</button>
        {/if}
      </fieldset>
    {/if}
  </div>
{/if}

<style>
  label {
    display: block;
    margin-bottom: 0.35rem;
    font-size: 0.95rem;
    color: var(--muted);
  }

  .results-label {
    margin-top: 1rem;
  }

  .search {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0.4rem;
  }

  .search-row {
    display: flex;
    width: 100%;
    gap: 0.6rem;
  }

  input,
  button {
    font: inherit;
    height: 2.75rem;
  }

  input[type="search"] {
    flex: 1 1 auto;
    min-width: 0;
    padding: 0 0.8rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--card);
    color: var(--ink);
  }

  input[type="search"]:focus-visible {
    border-color: var(--accent);
  }

  .submit {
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

  .submit:hover {
    background: var(--accent-dark);
  }

  .advanced-toggle {
    padding: 0 0.95rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--card);
    color: var(--ink);
    font-family: var(--display);
    font-size: 0.72rem;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    cursor: pointer;
  }

  .advanced-toggle:hover {
    border-color: var(--accent);
    color: var(--accent);
  }

  .advanced {
    margin-top: 0.75rem;
    padding: 0.85rem 1rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--card);
  }

  .language-field {
    margin: 0;
    padding: 0;
    border: 0;
  }

  .pos-field {
    margin: 0.9rem 0 0;
    padding: 0.85rem 0 0;
    border: 0;
    border-top: 1px solid var(--line);
  }

  .pos-hint {
    margin: 0.35rem 0 0;
    font-size: 0.85rem;
    color: var(--muted);
  }

  .pos-clear {
    height: 2rem;
    margin-top: 0.7rem;
    padding: 0 0.8rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--card);
    color: var(--ink);
    font-family: var(--display);
    font-size: 0.68rem;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    cursor: pointer;
  }

  .pos-clear:hover {
    border-color: var(--accent);
    color: var(--accent);
  }

  legend {
    padding: 0;
    font-family: var(--display);
    font-size: 0.68rem;
    font-weight: 600;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: var(--muted);
  }

  .language-options {
    display: flex;
    flex-wrap: wrap;
    gap: 0.65rem 1.25rem;
    margin-top: 0.55rem;
  }

  .language-option {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    margin: 0;
    font-size: 0.95rem;
    color: var(--ink);
    cursor: pointer;
  }

  .language-option input {
    width: 1rem;
    height: 1rem;
    margin: 0;
    accent-color: var(--accent);
  }

  input:focus-visible,
  button:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
</style>