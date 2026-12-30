<script lang="ts">
  import { onDestroy, onMount, tick } from "svelte";
  import { MediaQuery } from "svelte/reactivity";
  import athena from "./assets/athena-giustiniani.jpg";
  import {
    DIFFICULTY_LABEL,
    generateSentences,
    gradeTranslation,
    practiceRequest,
    prepareTutorProof,
    resumeTutorJobPolling,
    TutorRequestCancelled,
    type Difficulty,
    type Direction,
    type GradeResult,
    type Grading,
    type PracticeForm,
    type Sentence,
  } from "./api";
  import Button from "./Button.svelte";
  import type { GradedAttempt } from "./grade-report";
  import GradeReview from "./GradeReview.svelte";
  import { formatRomanNumeral, formatRomanRange } from "./roman.ts";
  import { keepForBack, keptForBack } from "./keep-for-back";
  import WordLookup from "./WordLookup.svelte";

  const SENTENCE_COUNT_OPTIONS = [1, 2, 3, 4, 5] as const;
  /** How long after pressing Grade the student can still cancel and fix the attempt. */
  const GRADE_CANCEL_WINDOW_SECONDS = 5;
  /** A device used with a mouse or trackpad. On a touch device, focusing a text box opens a keyboard over the page. */
  const mouseDevice = new MediaQuery("(hover: hover) and (pointer: fine)");

  /** The passage on the page and what the student has done with it. */
  type Practice = {
    direction: Direction;
    difficulty: Difficulty;
    sentence: Sentence;
    translation: string;
    grade: GradeResult | null;
    submitted: boolean;
  };

  const DIRECTION_LABEL: Record<Direction, string> = {
    "en-la": "English → Latin",
    "la-en": "Latin → English",
  };

  const DIFFICULTIES = Object.keys(DIFFICULTY_LABEL) as Difficulty[];

  const DIFFICULTY_HINT: Record<Difficulty, string> = {
    beginner:
      "Short clauses in the present tense with basic cases, and first relative clauses with qui. Core words for family, home, the farm, school, the market, and the weather.",
    elementary:
      "Builds on beginner: the imperfect and perfect, the genitive, more prepositions, and two clauses joined by et or sed. Adds words for travel, the sea, the body, feasts, the gods, and wild animals.",
    intermediate:
      "Builds on elementary: the future and pluperfect, the dative, and first subordinate clauses (when, after, because). Adds words for the army, city trades, and the games.",
    advanced:
      "Builds on intermediate: the passive, participles, the ablative absolute, indirect statement, and the first subjunctive clauses. Adds words for government, the estate, and myth.",
    expert:
      "Builds on advanced: long periodic sentences, the rest of the subjunctive, gerundives, and richer idiom. Adds words for empire, philosophy, duty, trade, nature, and poetry.",
  };

  const GRADINGS: readonly Grading[] = ["loose", "literal"];

  const GRADING_LABEL: Record<Grading, string> = {
    literal: "Strict",
    loose: "Lenient",
  };

  const GRADING_HINT: Record<Grading, string> = {
    literal:
      "English → Latin: match the reference wording (near-synonyms are not a full mark). Latin → English: idiomatic English is required and fully correct when the meaning is right.",
    loose: "Natural wording. A near-synonym or a fitting sense of a broad word can be fully correct.",
  };

  type TextField = {
    key: "theme" | "vocabulary" | "partsOfSpeech" | "constructions" | "tenses";
    id: string;
    label: string;
    placeholder: string;
    hint: string;
    maxlength?: number;
  };

  const THEME_FIELD: TextField = {
    key: "theme",
    id: "theme",
    label: "Theme",
    placeholder: "daily life in the forum",
    hint: "Optional. When you add a theme, every sentence will follow it - leave blank and Magister chooses the subject.",
    maxlength: 160,
  };

  const DETAIL_FIELDS: readonly TextField[] = [
    {
      key: "vocabulary",
      id: "vocabulary",
      label: "Vocabulary",
      placeholder: "puella, hortus, ambulo",
      hint: "Optional. Blank uses common Wheelock, Cambridge, and Ecce Romani words.",
      maxlength: 240,
    },
    {
      key: "partsOfSpeech",
      id: "parts-of-speech",
      label: "Parts of speech",
      placeholder: "noun, verb",
      hint: "Optional. Separate labels with commas.",
    },
    {
      key: "constructions",
      id: "constructions",
      label: "Constructions",
      placeholder: "purpose clause, ablative absolute",
      hint: "Optional. Separate labels with commas.",
    },
    {
      key: "tenses",
      id: "tenses",
      label: "Tenses",
      placeholder: "present, imperfect",
      hint: "Optional. Separate labels with commas.",
    },
  ];

  const NEW_FORM: PracticeForm = {
    sourceLanguage: "en",
    difficulty: "beginner",
    count: 3,
    theme: "",
    vocabulary: "",
    partsOfSpeech: "",
    constructions: "",
    tenses: "",
    notes: "",
  };

  type KeptPractice = { form: PracticeForm; grading: Grading; detailsOpen: boolean; practice: Practice | null };
  const kept = keptForBack<KeptPractice>("practice");
  let form = $state<PracticeForm>(kept?.form ?? NEW_FORM);
  let grading = $state<Grading>(kept?.grading ?? "loose");
  let detailsOpen = $state(kept?.detailsOpen ?? false);
  let practice = $state<Practice | null>(kept?.practice ?? null);
  keepForBack<KeptPractice>("practice", () => ({ form, grading, detailsOpen, practice: practiceToKeep() }));
  let status = $state(
    kept?.practice
      ? "Your passage is still here. Edit the translation and grade it, or ask for a new passage."
      : "Set the language and difficulty, then ask for a sentence.",
  );
  let error = $state("");
  let busy = $state(false);
  let translationEl = $state<HTMLTextAreaElement | undefined>();
  let practiceEl = $state<HTMLElement | undefined>();
  let gradeCancelSecondsLeft = $state(0);
  let gradeAbort: AbortController | null = null;
  let gradeCancelTimer: ReturnType<typeof setInterval> | null = null;
  /** Bumped on every grade and on cancel so a stale response cannot overwrite newer state. */
  let gradeRun = 0;

  const wantsSeveral = $derived(form.count !== null && form.count > 1);
  const generatingSentence = $derived(busy && practice === null);
  const gradingInProgress = $derived(busy && practice !== null);
  const pendingDirection = $derived<Direction>(form.sourceLanguage === "en" ? "en-la" : "la-en");
  const languageHint = $derived(
    form.sourceLanguage === "en"
      ? "You translate this sentence into Latin."
      : "You translate this sentence into English.",
  );

  function kicker(direction: Direction, difficulty: Difficulty): string {
    return `${DIRECTION_LABEL[direction]} · ${DIFFICULTY_LABEL[difficulty]} · ${GRADING_LABEL[grading]}`;
  }

  /** Leaving the page drops a grade still on its way, so the passage comes back ready to grade again. */
  function practiceToKeep(): Practice | null {
    return practice && gradingInProgress ? { ...practice, submitted: false } : practice;
  }

  function attemptOf({ direction, difficulty, sentence, translation }: Practice): GradedAttempt {
    return {
      direction,
      difficulty,
      grading,
      sourceText: sentence.sourceText,
      referenceTranslation: sentence.referenceTranslation,
      studentTranslation: translation,
      sentenceId: sentence.id,
    };
  }

  function onVisibilityChange() {
    if (document.visibilityState === "visible") {
      resumeTutorJobPolling();
    }
  }

  onMount(() => {
    prepareTutorProof();
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  });

  onDestroy(() => {
    stopGradeCancelWindow();
  });

  async function requestSentence(event: SubmitEvent) {
    event.preventDefault();
    error = "";

    let request;
    try {
      request = practiceRequest(form);
    } catch (err) {
      status = "Fix the sentence options, then ask again.";
      error = err instanceof Error ? err.message : "Could not get a sentence.";
      return;
    }

    practice = null;
    busy = true;
    status = wantsSeveral ? "Asking for sentences…" : "Asking for a sentence…";
    await tick();
    practiceEl?.scrollIntoView({ block: "center" });

    try {
      const [sentence] = await generateSentences(request);
      const { direction, difficulty } = request;
      practice = { direction, difficulty, sentence, translation: "", grade: null, submitted: false };
      status = "Translate the passage, then grade it.";
      await tick();
      practiceEl?.scrollIntoView({ block: "center" });
    } catch (err) {
      status = "Ask for a sentence to try again.";
      error = err instanceof Error ? err.message : "Could not get a sentence.";
    } finally {
      busy = false;
    }

    if (!mouseDevice.current) return;
    // The box is disabled while busy, and a disabled box cannot take focus.
    await tick();
    translationEl?.focus({ preventScroll: true });
  }

  async function submitGrade() {
    const current = practice;
    if (!current || busy) return;
    const run = ++gradeRun;
    const abort = new AbortController();
    gradeAbort = abort;
    error = "";
    current.submitted = true;
    current.grade = null;
    busy = true;
    status = "Grading in progress…";
    startGradeCancelWindow();
    await tick();
    practiceEl?.scrollIntoView({ block: "nearest" });

    try {
      const { sentenceId: _sentenceId, ...attempt } = attemptOf(current);
      const grade = await gradeTranslation(attempt, abort.signal);
      if (run !== gradeRun) return;
      current.grade = grade;
      status = "Edit the translation and grade again, or ask for a new passage.";
    } catch (err) {
      if (run !== gradeRun || err instanceof TutorRequestCancelled) return;
      status = "Your translation is still here. Grade again when you are ready.";
      error = err instanceof Error ? err.message : "Could not grade the translation.";
    } finally {
      if (run === gradeRun) {
        busy = false;
        gradeAbort = null;
        stopGradeCancelWindow();
      }
    }
  }

  async function cancelGrade() {
    const current = practice;
    if (!current || !gradingInProgress || gradeCancelSecondsLeft <= 0) return;
    gradeRun += 1;
    gradeAbort?.abort();
    gradeAbort = null;
    stopGradeCancelWindow();
    current.submitted = false;
    current.grade = null;
    busy = false;
    error = "";
    status = "Grading cancelled. Fix your translation, then grade again.";
    await tick();
    translationEl?.focus();
  }

  function stopGradeCancelWindow() {
    if (gradeCancelTimer !== null) clearInterval(gradeCancelTimer);
    gradeCancelTimer = null;
    gradeCancelSecondsLeft = 0;
  }

  function startGradeCancelWindow() {
    stopGradeCancelWindow();
    gradeCancelSecondsLeft = GRADE_CANCEL_WINDOW_SECONDS;
    gradeCancelTimer = setInterval(() => {
      gradeCancelSecondsLeft -= 1;
      if (gradeCancelSecondsLeft <= 0) stopGradeCancelWindow();
    }, 1000);
  }
</script>

{#snippet textField(field: TextField)}
  <div class="field">
    <label for={field.id}>{field.label}</label>
    <input
      id={field.id}
      name={field.key}
      type="text"
      bind:value={form[field.key]}
      disabled={busy}
      maxlength={field.maxlength}
      autocomplete="off"
      placeholder={field.placeholder}
      aria-describedby="{field.id}-hint"
    />
    <p class="hint" id="{field.id}-hint">{field.hint}</p>
  </div>
{/snippet}

{#snippet progress(label: string, text: string)}
  <div class="sentence-loading-body">
    <div class="sentence-progress" role="progressbar" aria-label={label}></div>
    <p class="sentence-loading-text">{text}</p>
  </div>
{/snippet}

<main class="page">
  <figure class="banner">
    <img
      src={athena}
      width="1132"
      height="1800"
      alt="Marble statue of Athena Giustiniani in the Vatican Museums: helmet, spear, aegis, and a snake at her feet."
    />
    <figcaption>
      Athena Giustiniani, Vatican Museums. Photograph:
      <a
        href="https://commons.wikimedia.org/wiki/File:Athena_Giustiniani_-_Braccio_Nuovo,_Museo_Chiaramonti_-_Vatican_Museums_-_DSC00910.jpg"
      >
        Daderot
      </a>
      (CC0).
    </figcaption>
  </figure>

  <div class="sheet">
    <h1>Sentences</h1>
    <p class="lede">Translate a sentence. Classical Latin; macrons are optional.</p>

    <form class="menu" aria-label="Sentence options" novalidate onsubmit={requestSentence}>
      <fieldset disabled={busy}>
        <legend>Language</legend>
        <div class="radios">
          <label>
            <input type="radio" name="sentence-language" value="en" bind:group={form.sourceLanguage} />
            English
          </label>
          <label>
            <input type="radio" name="sentence-language" value="la" bind:group={form.sourceLanguage} />
            Latin
          </label>
        </div>
        <p class="hint">{languageHint}</p>
      </fieldset>

      <fieldset disabled={busy}>
        <legend>Difficulty</legend>
        <div class="radios">
          {#each DIFFICULTIES as level (level)}
            <label>
              <input type="radio" name="sentence-difficulty" value={level} bind:group={form.difficulty} />
              {DIFFICULTY_LABEL[level]}
            </label>
          {/each}
        </div>
        <p class="hint" id="difficulty-hint">{DIFFICULTY_HINT[form.difficulty]}</p>
      </fieldset>

      <fieldset disabled={busy}>
        <legend>Grading</legend>
        <div class="radios">
          {#each GRADINGS as strictness (strictness)}
            <label>
              <input type="radio" name="grading" value={strictness} bind:group={grading} />
              {GRADING_LABEL[strictness]}
            </label>
          {/each}
        </div>
        <p class="hint" id="grading-hint">{GRADING_HINT[grading]}</p>
      </fieldset>

      {@render textField(THEME_FIELD)}

      <div class="field">
        <label for="count">How many</label>
        <select
          id="count"
          class="count numeral"
          name="count"
          bind:value={form.count}
          disabled={busy}
          aria-describedby="count-hint"
        >
          {#each SENTENCE_COUNT_OPTIONS as option (option)}
            <option value={option}>{formatRomanNumeral(option)}</option>
          {/each}
        </select>
        <p class="hint" id="count-hint">
          <span class="numeral">{formatRomanRange(1, 5) ?? "I to V"}</span>. They form one connected passage to
          translate.
        </p>
      </div>

      <details class="more" bind:open={detailsOpen}>
        <summary>Vocabulary, grammar, and notes</summary>
        {#each DETAIL_FIELDS as field (field.id)}
          {@render textField(field)}
        {/each}
        <div class="field">
          <label for="notes">Notes</label>
          <textarea
            id="notes"
            name="notes"
            bind:value={form.notes}
            disabled={busy}
            rows="3"
            maxlength="600"
            placeholder="Keep the sentences short."></textarea>
        </div>
      </details>

      <div class="actions">
        <Button type="submit" disabled={busy}>{wantsSeveral ? "New sentences" : "New sentence"}</Button>
      </div>
    </form>

    <p class="status" class:error={error.length > 0} aria-live="polite">{error || status}</p>

    {#if generatingSentence}
      <article class="sentence" bind:this={practiceEl} aria-busy="true" aria-live="polite">
        <p class="kicker">{kicker(pendingDirection, form.difficulty)}</p>
        {@render progress("Generating sentence", wantsSeveral ? "Composing sentences…" : "Composing your sentence…")}
      </article>
    {:else if practice}
      {@const item = practice}
      {@const { sentence } = item}
      <article class="sentence" bind:this={practiceEl} aria-busy={gradingInProgress}>
        <p class="kicker">{kicker(item.direction, item.difficulty)}</p>
        {#if sentence.theme}
          <p class="theme">{sentence.theme}</p>
        {/if}
        <p class="source">{sentence.sourceText}</p>
      </article>

      {#if sentence.hints.length > 0}
        <details>
          <summary>Hints</summary>
          <ul>
            {#each sentence.hints as hint, hintIndex (hintIndex)}
              <li>{hint}</li>
            {/each}
          </ul>
        </details>
      {/if}

      <WordLookup {sentence} />

      {#if !item.submitted}
        <p class="fortune" lang="la">Bonam Fortunam!</p>
      {/if}
      <label for="translation">Your translation</label>
      <textarea
        id="translation"
        bind:this={translationEl}
        value={item.translation}
        oninput={(event) => (item.translation = event.currentTarget.value)}
        disabled={busy}
        rows={(form.count ?? 1) > 2 ? 8 : 5}
        lang={sentence.targetLanguage}
        spellcheck={sentence.targetLanguage === "en"}
        autocorrect={sentence.targetLanguage === "en" ? "on" : "off"}
        writingsuggestions={sentence.targetLanguage === "en"}
        autocomplete="off"
        autocapitalize="off"
        placeholder={sentence.targetLanguage === "la"
          ? "Write the Latin here. Macrons are optional."
          : "Write the English here."}></textarea>

      <div class="actions">
        <Button secondary type="button" onclick={submitGrade} disabled={busy}>
          {gradingInProgress ? "Grading…" : "Grade"}
        </Button>
        {#if gradingInProgress && gradeCancelSecondsLeft > 0}
          <Button
            secondary
            type="button"
            onclick={() => void cancelGrade()}
            aria-label={`Cancel grading and edit your translation (${gradeCancelSecondsLeft} seconds left)`}
          >
            Cancel · {gradeCancelSecondsLeft}s
          </Button>
        {/if}
      </div>

      {#if gradingInProgress}
        <div class="grade-loading" aria-live="polite">
          {@render progress("Grading translation", "Grading in progress…")}
        </div>
      {:else if item.grade}
        <GradeReview attempt={attemptOf(item)} grade={item.grade} />
      {/if}
    {/if}
  </div>
</main>

<style>
  .page {
    display: grid;
    grid-template-columns: minmax(16rem, 28rem) minmax(22rem, 40rem);
    gap: 1.75rem 2rem;
    align-items: start;
    max-width: 72rem;
    margin: 0 auto;
    padding: 1.5rem 1.5rem 3rem;
  }

  .banner {
    margin: 0;
    padding: 0.5rem 0.5rem 0.7rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--card);
    box-shadow: var(--shadow);
  }

  .banner img {
    display: block;
    width: 100%;
    height: auto;
    border: 1px solid var(--line);
    background: #e4e0d8;
  }

  figcaption {
    margin-top: 0.7rem;
    padding: 0 0.25rem;
    color: var(--muted);
    text-align: center;
    font-size: 0.85rem;
    line-height: 1.45;
  }

  figcaption a {
    color: inherit;
  }

  figcaption a:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }

  .sheet {
    min-width: 0;
    padding-top: 0.35rem;
  }

  @media (max-width: 860px) {
    .page {
      grid-template-columns: 1fr;
    }
  }

  h1 {
    margin: 0 0 0.25rem;
    font-size: 2rem;
    letter-spacing: 0.05em;
  }

  .lede,
  .kicker,
  .status {
    color: var(--muted);
  }

  .lede {
    margin: 0 0 1.5rem;
    padding-bottom: 1rem;
    border-bottom: 1px solid var(--line);
  }

  .kicker {
    margin: 0;
    font-family: var(--display);
    font-size: 0.68rem;
    letter-spacing: 0.16em;
  }

  label {
    display: block;
    font-size: 0.95rem;
    margin-bottom: 0.35rem;
  }

  textarea,
  input[type="text"],
  select {
    width: 100%;
    padding: 0.55rem 0.8rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background-color: var(--card);
    color: var(--ink);
  }

  select {
    padding-right: 2.4rem;
  }

  textarea {
    min-height: 7rem;
    resize: vertical;
  }

  textarea:focus-visible,
  input:focus-visible,
  select:focus-visible {
    border-color: var(--accent);
  }

  textarea:focus-visible,
  input:focus-visible,
  select:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }

  fieldset {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 0.4rem;
    margin: 0 0 1rem;
    padding: 0;
    border: 0;
    min-width: 0;
  }

  legend {
    padding: 0;
    font-size: 0.95rem;
  }

  fieldset .hint {
    margin-top: 0;
  }

  .radios {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    width: 100%;
  }

  .radios label {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    min-height: 2.75rem;
    margin: 0;
    padding: 0.35rem 0.85rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--card);
    cursor: pointer;
  }

  .radios label:hover {
    border-color: var(--rule);
  }

  .radios label:has(:checked) {
    border-color: var(--accent);
    background-color: #f7ede3;
    box-shadow: inset 0 0 0 1px var(--accent);
  }

  .radios label:has(:disabled) {
    cursor: not-allowed;
  }

  .radios label:focus-within {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }

  .radios input:focus-visible {
    outline: none;
  }

  .hint,
  .theme {
    margin: 0.4rem 0 0;
    color: var(--muted);
    font-size: 0.95rem;
  }

  .menu .field {
    margin-bottom: 1rem;
  }

  .count {
    max-width: 6rem;
  }

  .more summary {
    width: fit-content;
    color: var(--ink);
    cursor: pointer;
  }

  .more[open] summary {
    margin-bottom: 0.85rem;
  }

  .field {
    flex: 1 1 12rem;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem;
    margin: 0.75rem 0 1.25rem;
  }

  .sentence {
    background: var(--card);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    padding: 1.1rem 1.25rem;
    overflow-wrap: break-word;
  }

  .sentence {
    margin: 1rem 0;
    text-align: center;
  }

  .sentence-loading-body {
    margin-top: 1rem;
    padding: 0 0.5rem 0.25rem;
  }

  .sentence-progress {
    height: 0.35rem;
    border-radius: 999px;
    background: color-mix(in srgb, var(--line) 70%, transparent);
    overflow: hidden;
    position: relative;
  }

  .sentence-progress::after {
    content: "";
    position: absolute;
    inset: 0;
    width: 40%;
    border-radius: inherit;
    background: linear-gradient(90deg, transparent, var(--accent), transparent);
    animation: sentence-progress 1.4s ease-in-out infinite;
  }

  @keyframes sentence-progress {
    0% {
      transform: translateX(-120%);
    }
    100% {
      transform: translateX(320%);
    }
  }

  .sentence-loading-text {
    margin: 0.85rem 0 0;
    color: var(--muted);
    font-size: 0.95rem;
  }

  .grade-loading {
    margin: 0 0 1.25rem;
    padding: 1rem 1.25rem;
    background: var(--card);
    border: 1px solid var(--line);
    border-radius: var(--radius);
  }

  .source {
    margin: 0.5rem 0 0;
    font-size: 1.35rem;
    line-height: 1.4;
  }

  .fortune {
    margin: 0 0 0.85rem;
    font-family: var(--display);
    font-size: 1.05rem;
    letter-spacing: 0.08em;
    text-align: center;
    color: var(--accent);
  }

  .status {
    min-height: 1.5em;
  }

  .error {
    color: var(--bad);
  }

  details {
    margin: 0.75rem 0 1rem;
    color: var(--muted);
  }

  .more {
    color: var(--ink);
  }

  ul {
    margin: 0.4rem 0 0;
    padding-left: 1.2rem;
  }
</style>
