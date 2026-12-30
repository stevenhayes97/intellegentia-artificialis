<script lang="ts">
  import { onMount } from "svelte";
  import forum from "./assets/forum-romanum-columns.jpg";
  import { ApiError, fetchFlashcardThemes, fetchFlashcards } from "./api";
  import {
    FLASHCARD_CONJUGATIONS,
    FLASHCARD_DECLENSIONS,
    FLASHCARD_FORMATS,
    FLASHCARD_MAX_COUNT,
    FLASHCARD_MIN_COUNT,
    FLASHCARD_PARTS,
    defaultFlashcardSettings,
    flashcardGrammar,
    flashcardLatin,
    flashcardSettingsProblem,
    type Flashcard,
    type FlashcardLevel,
    type FlashcardSettings,
    type FlashcardTheme,
  } from "./flashcards";
  import MetaParts from "./MetaParts.svelte";
  import { formatRomanNumeral } from "./roman";
  import { wordHref } from "./page-links";
  import { keepForBack, keptForBack } from "./keep-for-back";

  const LEVELS: readonly { value: FlashcardLevel; label: string }[] = [
    { value: "beginner", label: "Beginner" },
    { value: "elementary", label: "Elementary" },
    { value: "intermediate", label: "Intermediate" },
    { value: "advanced", label: "Advanced" },
    { value: "expert", label: "Expert" },
  ];

  type KeptDeck = {
    settings: FlashcardSettings;
    cards: Flashcard[];
    available: number;
    index: number;
    flipped: boolean;
    deckOpen: boolean;
  };
  const kept = keptForBack<KeptDeck>("deck");
  let settings = $state<FlashcardSettings>(kept?.settings ?? defaultFlashcardSettings());
  let themes = $state<FlashcardTheme[]>([]);
  let themesFailed = $state(false);

  let loading = $state(false);
  let error = $state("");
  let cards = $state<Flashcard[]>(kept?.cards ?? []);
  let available = $state(kept?.available ?? 0);
  let index = $state(kept?.index ?? 0);
  let flipped = $state(kept?.flipped ?? false);
  let deckOpen = $state(kept?.deckOpen ?? false);
  keepForBack<KeptDeck>("deck", () => ({ settings, cards, available, index, flipped, deckOpen }));
  let cardButton = $state<HTMLButtonElement>();

  const problem = $derived(flashcardSettingsProblem(settings));
  const current = $derived(cards[index] ?? null);
  const declensionsApply = $derived(settings.parts.includes("noun") || settings.parts.includes("adjective"));
  const conjugationsApply = $derived(settings.parts.includes("verb"));

  const themeLabel = $derived.by(() => {
    const value = settings.theme;
    if (value.startsWith("level:")) {
      const level = LEVELS.find((item) => item.value === value.slice(6));
      return level ? `All ${level.label.toLowerCase()} themes` : "All themes";
    }
    if (value.startsWith("unit:")) {
      const theme = themes.find((item) => item.unit === Number(value.slice(5)));
      return theme ? theme.title : "All themes";
    }
    return "All themes";
  });

  onMount(async () => {
    try {
      themes = await fetchFlashcardThemes();
    } catch {
      themesFailed = true;
    }
  });

  async function makeDeck(event?: SubmitEvent) {
    event?.preventDefault();
    if (problem || loading) return;
    loading = true;
    error = "";
    try {
      const deck = await fetchFlashcards($state.snapshot(settings));
      if (deck.cards.length === 0) {
        error =
          "No words match these settings. Tick more declensions, conjugations, or parts of speech, or pick another theme.";
        return;
      }
      cards = deck.cards;
      available = deck.available;
      index = 0;
      flipped = false;
      deckOpen = true;
      requestAnimationFrame(() => cardButton?.focus());
    } catch (err) {
      error = err instanceof ApiError ? err.message : "Flashcards are temporarily unavailable. Try again in a moment.";
    } finally {
      loading = false;
    }
  }

  function go(step: number) {
    const next = index + step;
    if (next < 0 || next >= cards.length) return;
    index = next;
    flipped = false;
  }

  function shuffle() {
    const shuffled = [...cards];
    for (let i = shuffled.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j]!, shuffled[i]!];
    }
    cards = shuffled;
    index = 0;
    flipped = false;
  }

  function changeSettings() {
    deckOpen = false;
    error = "";
  }

  function onKeydown(event: KeyboardEvent) {
    if (!deckOpen || event.altKey || event.ctrlKey || event.metaKey) return;
    const target = event.target;
    if (
      target instanceof HTMLInputElement ||
      target instanceof HTMLSelectElement ||
      target instanceof HTMLTextAreaElement
    ) {
      return;
    }
    if (event.key === "ArrowRight") {
      event.preventDefault();
      go(1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      go(-1);
    }
  }
</script>

<svelte:window onkeydown={onKeydown} />

<main class="page">
  <img
    class="ground"
    src={forum}
    width="1800"
    height="1200"
    alt="Columns in the Roman Forum, seen through the Arch of Septimius Severus."
  />

  <article class="sheet">
    <p class="where">Vocabulary</p>
    <h1>Flashcards</h1>

    {#if !deckOpen}
      <p class="lede">
        Make a deck from the graded vocabulary used for generated sentences. Each card shows an English word; flip it
        for the Latin, its grammar, and how to say it.
      </p>

      <form onsubmit={makeDeck} novalidate aria-label="Flashcard options">
        <div class="row-fields">
          <div class="field">
            <label for="flashcard-count">Length</label>
            <input
              id="flashcard-count"
              type="number"
              inputmode="numeric"
              min={FLASHCARD_MIN_COUNT}
              max={FLASHCARD_MAX_COUNT}
              step="1"
              bind:value={settings.count}
              disabled={loading}
            />
          </div>

          <div class="field">
            <label for="flashcard-format">Card format</label>
            <select id="flashcard-format" bind:value={settings.format} disabled={loading}>
              {#each FLASHCARD_FORMATS as format (format.value)}
                <option value={format.value}>{format.label}</option>
              {/each}
            </select>
          </div>
        </div>

        <div class="field">
          <label for="flashcard-theme">Theme</label>
          <select id="flashcard-theme" bind:value={settings.theme} disabled={loading}>
            <option value="all">All themes</option>
            {#each LEVELS as level (level.value)}
              {@const levelThemes = themes.filter((theme) => theme.level === level.value)}
              {#if levelThemes.length > 0}
                <optgroup label={level.label}>
                  <option value={`level:${level.value}`}>All {level.label.toLowerCase()} themes</option>
                  {#each levelThemes as theme (theme.unit)}
                    <option value={`unit:${theme.unit}`}>{theme.title} ({theme.topic})</option>
                  {/each}
                </optgroup>
              {/if}
            {/each}
          </select>
          {#if themesFailed}
            <p class="hint">The theme list could not be loaded, so decks draw from every theme.</p>
          {/if}
        </div>

        <fieldset disabled={loading}>
          <legend>Parts of speech</legend>
          <div class="chips">
            {#each FLASHCARD_PARTS as part (part.value)}
              <label>
                <input type="checkbox" value={part.value} bind:group={settings.parts} />
                {part.label}
              </label>
            {/each}
          </div>
        </fieldset>

        <fieldset disabled={loading} class:inactive={!declensionsApply}>
          <legend>Declensions</legend>
          <div class="chips">
            {#each FLASHCARD_DECLENSIONS as declension (declension)}
              <label>
                <input type="checkbox" value={declension} bind:group={settings.declensions} />
                <span class="numeral">{formatRomanNumeral(declension)}</span>
              </label>
            {/each}
          </div>
          <p class="hint">For nouns and adjectives. Adjectives like bonus, bona, bonum count as I and II.</p>
        </fieldset>

        <fieldset disabled={loading} class:inactive={!conjugationsApply}>
          <legend>Conjugations</legend>
          <div class="chips">
            {#each FLASHCARD_CONJUGATIONS as conjugation (conjugation)}
              <label>
                <input type="checkbox" value={conjugation} bind:group={settings.conjugations} />
                {#if conjugation === "irregular"}
                  Irregular
                {:else}
                  <span class="numeral">{formatRomanNumeral(Number(conjugation))}</span>
                {/if}
              </label>
            {/each}
          </div>
          <p class="hint">For verbs.</p>
        </fieldset>

        <div class="actions">
          {#if problem}
            <p class="problem" role="status">{problem}</p>
          {/if}
          <button type="submit" class="primary" disabled={Boolean(problem) || loading}>
            {loading ? "Making flashcards..." : "Make flashcards"}
          </button>
        </div>
      </form>

      {#if error}
        <p class="error" role="alert">{error}</p>
      {/if}
    {:else if current}
      <p class="lede">
        {themeLabel}. {cards.length}
        {cards.length === 1 ? "card" : "cards"}{#if available < settings.count}
          {" "}(only {available} {available === 1 ? "word matches" : "words match"} these settings){/if}.
      </p>

      <p class="progress" aria-live="polite">Card {index + 1} of {cards.length}</p>

      <button
        type="button"
        class="flashcard"
        class:flipped
        bind:this={cardButton}
        aria-label={flipped ? `${flashcardLatin(current)}. Show the English.` : `${current.english}. Show the Latin.`}
        onclick={() => (flipped = !flipped)}
      >
        <span class="inner">
          <span class="face front" aria-hidden={flipped}>
            <span class="speech">{current.speech}</span>
            <span class="english">{current.english}</span>
            <span class="tap">Flip for the Latin</span>
          </span>
          <span class="face back" aria-hidden={!flipped}>
            <span class="latin" lang="la">{flashcardLatin(current)}</span>
            <span class="grammar">
              <MetaParts parts={flashcardGrammar(current)} />
            </span>
            {#if current.pronunciation}
              <span class="pronunciation">{current.pronunciation}</span>
            {/if}
            <span class="english-small">{current.english}</span>
          </span>
        </span>
      </button>

      <div class="controls">
        <button type="button" onclick={() => go(-1)} disabled={index === 0}>Previous</button>
        <button type="button" class="primary" onclick={() => (flipped = !flipped)}>Flip</button>
        <button type="button" onclick={() => go(1)} disabled={index === cards.length - 1}>Next</button>
      </div>
      <p class="keys">Arrow keys move between cards; Space or Enter flips.</p>

      {#if flipped}
        <p class="entry">
          <a href={wordHref(current.key)}>Dictionary entry for {current.forms[0]}</a>
        </p>
      {/if}

      <div class="deck-actions">
        <button type="button" onclick={shuffle}>Shuffle</button>
        <button type="button" onclick={() => makeDeck()} disabled={loading}>
          {loading ? "Drawing..." : "New cards"}
        </button>
        <button type="button" onclick={changeSettings}>Change settings</button>
      </div>
      {#if error}
        <p class="error" role="alert">{error}</p>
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
  .page {
    position: relative;
    min-height: calc(100vh - 3.25rem);
    padding: clamp(3rem, 10vh, 6rem) 1.25rem 3rem;
  }

  .sheet {
    position: relative;
    z-index: 1;
    max-width: min(42rem, 100%);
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
  label,
  legend,
  .hint,
  .progress,
  .keys,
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

  .lede {
    margin: 0.4rem 0 1.25rem;
    padding-bottom: 1rem;
    border-bottom: 1px solid var(--line);
    text-align: center;
    font-size: 0.95rem;
    line-height: 1.45;
  }

  .row-fields {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
    gap: 1rem;
  }

  @media (max-width: 520px) {
    .row-fields {
      grid-template-columns: 1fr;
      gap: 0;
    }
  }

  .field {
    margin: 0 0 1rem;
  }

  label {
    display: block;
    margin-bottom: 0.35rem;
    font-size: 0.95rem;
  }

  input[type="number"],
  select {
    width: 100%;
    min-height: 2.75rem;
    padding: 0.55rem 0.8rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background-color: var(--card);
    color: var(--ink);
  }

  input:focus-visible,
  select:focus-visible,
  button:focus-visible {
    border-color: var(--accent);
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }

  fieldset {
    margin: 0 0 1rem;
    padding: 0;
    border: 0;
    min-width: 0;
  }

  fieldset.inactive {
    opacity: 0.6;
  }

  legend {
    padding: 0;
    margin-bottom: 0.4rem;
    font-size: 0.95rem;
  }

  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  .chips label {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    min-height: 2.75rem;
    margin: 0;
    padding: 0.35rem 0.85rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--card);
    color: var(--ink);
    cursor: pointer;
  }

  .chips label:hover {
    border-color: var(--rule);
  }

  .chips label:has(:checked) {
    border-color: var(--accent);
    background-color: #f7ede3;
    box-shadow: inset 0 0 0 1px var(--accent);
  }

  .chips label:focus-within {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }

  .chips input {
    accent-color: var(--accent);
  }

  .chips input:focus-visible {
    outline: none;
  }

  .hint {
    margin: 0.4rem 0 0;
    font-size: 0.88rem;
    line-height: 1.4;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: 0.75rem;
    margin-top: 0.5rem;
  }

  .problem {
    flex: 1;
    margin: 0;
    color: var(--bad);
    font-size: 0.92rem;
  }

  button {
    min-height: 2.75rem;
    padding: 0 1.1rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--card);
    color: var(--accent);
    font-family: var(--display);
    font-size: 0.78rem;
    letter-spacing: 0.12em;
    cursor: pointer;
  }

  button:hover:not(:disabled) {
    border-color: var(--accent);
  }

  button.primary {
    border-color: var(--accent);
    background: var(--accent);
    color: var(--card);
  }

  button.primary:hover:not(:disabled) {
    background: var(--accent-dark);
    border-color: var(--accent-dark);
  }

  button:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }

  .error {
    margin: 1rem 0 0;
    color: var(--bad);
    line-height: 1.45;
  }

  .progress {
    margin: 0 0 0.75rem;
    text-align: center;
    font-family: var(--display);
    font-size: 0.78rem;
    letter-spacing: 0.14em;
  }

  /* The card: a 3D flip between two faces stacked in one grid cell. */
  .flashcard {
    display: block;
    width: 100%;
    min-height: 15rem;
    padding: 0;
    border: 0;
    background: none;
    font-family: var(--text);
    letter-spacing: normal;
    perspective: 1400px;
  }

  .flashcard:hover:not(:disabled) {
    border: 0;
  }

  .inner {
    display: grid;
    min-height: inherit;
    transition: transform 0.45s ease;
    transform-style: preserve-3d;
  }

  .flashcard.flipped .inner {
    transform: rotateY(180deg);
  }

  .face {
    grid-area: 1 / 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 0.6rem;
    padding: 1.75rem 1.25rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    outline: 1px solid var(--line);
    outline-offset: -6px;
    background: var(--card);
    color: var(--ink);
    box-shadow: var(--shadow);
    text-align: center;
    backface-visibility: hidden;
  }

  .back {
    transform: rotateY(180deg);
  }

  .speech {
    color: var(--muted);
    font-family: var(--display);
    font-size: 0.72rem;
    letter-spacing: 0.16em;
  }

  .english {
    font-size: clamp(1.6rem, 6vw, 2.2rem);
    line-height: 1.2;
  }

  .tap {
    color: var(--muted);
    font-size: 0.85rem;
  }

  .latin {
    font-size: clamp(1.35rem, 5vw, 1.85rem);
    line-height: 1.3;
    letter-spacing: 0.02em;
  }

  .grammar {
    font-size: 1rem;
  }

  .pronunciation {
    font-family: var(--display);
    font-size: 0.95rem;
    letter-spacing: 0.1em;
    color: var(--accent);
  }

  .english-small {
    margin-top: 0.4rem;
    color: var(--muted);
    font-size: 0.9rem;
  }

  .controls,
  .deck-actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.6rem;
    margin-top: 1.1rem;
  }

  .deck-actions {
    margin-top: 1.25rem;
    padding-top: 1.1rem;
    border-top: 1px solid var(--line);
  }

  .keys {
    margin: 0.6rem 0 0;
    text-align: center;
    font-size: 0.82rem;
  }

  .entry {
    margin: 0.6rem 0 0;
    text-align: center;
    font-size: 0.92rem;
  }

  .credit {
    margin: 1.5rem 0 0;
    padding-top: 1rem;
    border-top: 1px solid var(--line);
    font-size: 0.82rem;
    line-height: 1.45;
    text-align: center;
  }

  a {
    color: var(--accent);
  }

  @media (prefers-reduced-motion: reduce) {
    .inner {
      transition: none;
    }
  }
</style>
