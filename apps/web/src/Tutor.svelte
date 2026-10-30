<script lang="ts">
  import { tick } from "svelte";
  import athena from "./assets/athena-giustiniani.jpg";
  import {
    generateSentence,
    gradeTranslation,
    type Difficulty,
    type Direction,
    type GradeResult,
    type Sentence,
    type Verdict,
  } from "./api";

  type Exercise = {
    sentence: Sentence;
    direction: Direction;
    difficulty: Difficulty;
  };

  const DIRECTION_LABEL: Record<Direction, string> = {
    "en-la": "English → Latin",
    "la-en": "Latin → English",
  };

  const VERDICT_LABEL: Record<Verdict, string> = {
    correct: "Correct",
    mostly_correct: "Mostly correct",
    partial: "Partial",
    incorrect: "Incorrect",
    needs_attempt: "Needs attempt",
  };

  let direction = $state<Direction>("en-la");
  let difficulty = $state<Difficulty>("beginner");
  let exercise = $state<Exercise | null>(null);
  let translation = $state("");
  let grade = $state<GradeResult | null>(null);
  let status = $state("Choose a direction, then ask for a sentence.");
  let error = $state("");
  let busy = $state(false);
  let translationEl = $state<HTMLTextAreaElement | undefined>();

  let canGrade = $derived(exercise !== null && !busy);

  function titleCase(value: string): string {
    return value.charAt(0).toUpperCase() + value.slice(1);
  }

  function tone(verdict: Verdict): string {
    if (verdict === "correct" || verdict === "mostly_correct") return "correct";
    if (verdict === "incorrect") return "incorrect";
    return "nudge";
  }

  async function requestSentence() {
    error = "";
    grade = null;
    translation = "";
    exercise = null;
    busy = true;
    status = "Asking for a sentence…";

    try {
      const sentence = await generateSentence(direction, difficulty);
      exercise = { sentence, direction, difficulty };
      status = "Translate the sentence, then grade it.";
      await tick();
      translationEl?.focus();
    } catch (err) {
      status = "Ask for a sentence to try again.";
      error = err instanceof Error ? err.message : "Could not get a sentence.";
    } finally {
      busy = false;
    }
  }

  async function submitGrade() {
    if (!exercise || busy) return;
    error = "";
    busy = true;
    status = "Grading your translation…";

    try {
      grade = await gradeTranslation({
        direction: exercise.direction,
        difficulty: exercise.difficulty,
        sourceText: exercise.sentence.sourceText,
        referenceTranslation: exercise.sentence.referenceTranslation,
        studentTranslation: translation,
      });
      status = "Edit the translation and grade again, or ask for a new sentence.";
    } catch (err) {
      grade = null;
      status = "Your translation is still here. Grade again when you are ready.";
      error = err instanceof Error ? err.message : "Could not grade the translation.";
    } finally {
      busy = false;
    }
  }
</script>

<main class="page">
  <figure class="banner">
    <img
      src={athena}
      width="1132"
      height="1800"
      alt="Marble statue of Athena Giustiniani in the Vatican Museums: helmet, spear, aegis, and a snake at her feet."
    />
    <figcaption>
      Athena Giustiniani, Vatican Museums.
      Photograph:
      <a href="https://commons.wikimedia.org/wiki/File:Athena_Giustiniani_-_Braccio_Nuovo,_Museo_Chiaramonti_-_Vatican_Museums_-_DSC00910.jpg">Daderot</a>
      (CC0).
    </figcaption>
  </figure>

  <div class="sheet">
  <h1>Sentences</h1>
  <p class="lede">Translate one sentence. Classical Latin; macrons are optional.</p>

  <div class="row">
    <div class="field">
      <label for="direction">Direction</label>
      <select id="direction" bind:value={direction} disabled={busy}>
        <option value="en-la">English → Latin</option>
        <option value="la-en">Latin → English</option>
      </select>
    </div>
    <div class="field">
      <label for="difficulty">Difficulty</label>
      <select id="difficulty" bind:value={difficulty} disabled={busy}>
        <option value="beginner">Beginner</option>
        <option value="intermediate">Intermediate</option>
        <option value="advanced">Advanced</option>
      </select>
    </div>
  </div>

  <div class="actions">
    <button type="button" onclick={requestSentence} disabled={busy}>New sentence</button>
  </div>

  <p class="status" class:error={error.length > 0} aria-live="polite">{error || status}</p>

  {#if exercise}
    <article class="sentence">
      <p class="kicker">
        {DIRECTION_LABEL[exercise.direction]} · {titleCase(exercise.difficulty)}
      </p>
      <p class="source">{exercise.sentence.sourceText}</p>
    </article>

    {#if exercise.sentence.hints.length > 0}
      <details>
        <summary>Hints</summary>
        <ul>
          {#each exercise.sentence.hints as hint, index (index)}
            <li>{hint}</li>
          {/each}
        </ul>
      </details>
    {/if}

    <label for="translation">Your translation</label>
    <textarea
      id="translation"
      bind:this={translationEl}
      bind:value={translation}
      disabled={busy}
      rows="5"
      spellcheck={exercise.sentence.targetLanguage === "en"}
      placeholder={exercise.sentence.targetLanguage === "la"
        ? "Write the Latin here. Macrons are optional."
        : "Write the English here."}
    ></textarea>

    <div class="actions">
      <button class="secondary" type="button" onclick={submitGrade} disabled={!canGrade}>Grade</button>
    </div>
  {/if}

  {#if grade}
    <section class="result" aria-live="polite">
      {#if grade.motto}
        <h2 class="motto">{grade.motto.latin}</h2>
        <p class="gloss">{grade.motto.english}</p>
      {:else if grade.verdict === "needs_attempt"}
        <h2>Try first</h2>
      {:else}
        <h2>Result</h2>
      {/if}

      {#if grade.verdict === "needs_attempt"}
        <p class="nudge">{grade.feedback}</p>
      {:else}
        <p class="score {tone(grade.verdict)}">
          {grade.score} / 10 · {VERDICT_LABEL[grade.verdict]}
        </p>
        <p>{grade.feedback}</p>
        {#if grade.correctedTranslation}
          <p><strong>Correction:</strong> {grade.correctedTranslation}</p>
        {/if}
        {#if grade.errors.length > 0}
          <p><strong>Issues</strong></p>
          <ul>
            {#each grade.errors as item, index (index)}
              <li><strong>{item.span}</strong>: {item.issue} → {item.fix}</li>
            {/each}
          </ul>
        {/if}
        {#if grade.nuanceNotes.length > 0}
          <p><strong>Notes</strong></p>
          <ul>
            {#each grade.nuanceNotes as note, index (index)}
              <li>{note}</li>
            {/each}
          </ul>
        {/if}
      {/if}
    </section>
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

  h2 {
    margin: 0 0 0.5rem;
    font-size: 1.15rem;
  }

  .lede,
  .kicker,
  .gloss,
  .status {
    color: var(--muted);
  }

  .lede {
    margin: 0 0 1.5rem;
    padding-bottom: 1rem;
    border-bottom: 1px solid var(--line);
  }

  .kicker,
  .gloss {
    margin: 0;
    font-size: 0.95rem;
  }

  .kicker {
    font-family: var(--display);
    font-size: 0.68rem;
    letter-spacing: 0.16em;
  }

  label {
    display: block;
    font-size: 0.95rem;
    margin-bottom: 0.35rem;
  }

  select,
  textarea,
  button {
    font: inherit;
  }

  select,
  textarea {
    width: 100%;
    padding: 0.55rem 0.8rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--card);
    color: var(--ink);
  }

  textarea {
    min-height: 7rem;
    resize: vertical;
  }

  select:focus-visible,
  textarea:focus-visible {
    border-color: var(--accent);
  }

  button:focus-visible,
  select:focus-visible,
  textarea:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }

  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem 1rem;
    margin-bottom: 1rem;
  }

  .field {
    flex: 1 1 12rem;
  }

  button {
    min-height: 2.75rem;
    padding: 0 1.2rem;
    border: 1px solid var(--accent);
    border-radius: var(--radius);
    background: var(--accent);
    color: #fffdf8;
    font-family: var(--display);
    font-size: 0.8rem;
    letter-spacing: 0.12em;
    cursor: pointer;
  }

  button:hover:not(:disabled) {
    background: var(--accent-dark);
    border-color: var(--accent-dark);
  }

  button:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }

  button.secondary {
    background: transparent;
    color: var(--accent);
  }

  button.secondary:hover:not(:disabled) {
    background: var(--accent);
    color: #fffdf8;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem;
    margin: 0.75rem 0 1.25rem;
  }

  .sentence,
  .result {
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

  .source {
    margin: 0.5rem 0 0;
    font-size: 1.35rem;
    line-height: 1.4;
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

  .motto {
    font-style: italic;
    font-size: 1.45rem;
    letter-spacing: 0.02em;
    margin-bottom: 0.15rem;
  }

  .score {
    font-size: 1.4rem;
  }

  .correct {
    color: var(--ok);
  }

  .incorrect {
    color: var(--bad);
  }

  .nudge {
    color: var(--accent);
  }

  ul {
    margin: 0.4rem 0 0;
    padding-left: 1.2rem;
  }
</style>
