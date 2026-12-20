<script lang="ts">
  import { onDestroy, onMount, tick } from "svelte";
  import athena from "./assets/athena-giustiniani.jpg";
  import {
    fileGradeReport,
    generateSentences,
    gradeTranslation,
    lookupCuratedWord,
    prepareTutorProof,
    resumeTutorJobPolling,
    practiceRequest,
    TutorRequestCancelled,
    type CuratedLookup,
    type CuratedLookupWord,
    type WordMatch,
    DIFFICULTY_LABEL,
    type Difficulty,
    type Direction,
    type GradeResult,
    type Grading,
    type Sentence,
    type Verdict,
  } from "./api";
  import { formatConjugationRoman, formatSpeechType, wordMetaParts } from "./speech-type";
  import PrincipalLine from "./PrincipalLine.svelte";
  import { gradeReportDraftUrl, type GradeReportKind } from "./grade-report";
  import { formatRomanNumeral, formatRomanRange } from "./roman.ts";

  const SENTENCE_COUNT_OPTIONS = [1, 2, 3, 4, 5] as const;
  /** How long after pressing Grade the student can still cancel and fix the attempt. */
  const GRADE_CANCEL_WINDOW_SECONDS = 5;

  type PracticeItem = {
    sentence: Sentence;
    translation: string;
    grade: GradeResult | null;
    submitted: boolean;
  };

  type Batch = {
    direction: Direction;
    difficulty: Difficulty;
    items: PracticeItem[];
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

  const GRADING_LABEL: Record<Grading, string> = {
    literal: "Strict",
    loose: "Lenient",
  };

  const GRADING_HINT: Record<Grading, string> = {
    literal:
      "English → Latin: match the reference wording (near-synonyms are not a full mark). Latin → English: idiomatic English is required and fully correct when the meaning is right.",
    loose: "Natural wording. A near-synonym or a fitting sense of a broad word can be fully correct.",
  };

  let sourceLanguage = $state<"en" | "la">("en");
  let difficulty = $state<Difficulty>("beginner");
  let grading = $state<Grading>("loose");
  let theme = $state("");
  let sentenceCount = $state<number | null>(3);
  let vocabulary = $state("");
  let partsOfSpeech = $state("");
  let constructions = $state("");
  let tenses = $state("");
  let notes = $state("");
  let batch = $state<Batch | null>(null);
  let status = $state("Set the language and difficulty, then ask for a sentence.");
  let error = $state("");
  let busy = $state(false);
  let translationEl = $state<HTMLTextAreaElement | undefined>();
  let practiceEl = $state<HTMLElement | undefined>();
  let lookupQuery = $state("");
  let lookupBusy = $state(false);
  let lookupResult = $state<CuratedLookup | null>(null);
  let lookupError = $state("");
  let lookupPickKey = $state<string | null>(null);
  let reportComment = $state("");
  let reportBusy = $state(false);
  let reportNotice = $state("");
  let reportIssueUrl = $state("");
  let gradeCancelSecondsLeft = $state(0);
  let gradeAbort: AbortController | null = null;
  let gradeCancelTimer: ReturnType<typeof setInterval> | null = null;
  /** Bumped on every grade and on cancel so a stale response cannot overwrite newer state. */
  let gradeRun = 0;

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

  async function cancelGrade() {
    const current = batch?.items[0];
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

  function resetGradeReport() {
    reportComment = "";
    reportNotice = "";
    reportIssueUrl = "";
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

  let active = $derived(batch?.items[0] ?? null);
  let canGrade = $derived(active !== null && !busy);
  let generatingSentence = $derived(busy && batch === null);
  let gradingInProgress = $derived(busy && batch !== null);
  let pendingDirection = $derived<Direction>(sourceLanguage === "en" ? "en-la" : "la-en");
  let languageHint = $derived(
    sourceLanguage === "en" ? "You translate this sentence into Latin." : "You translate this sentence into English.",
  );

  function tone(verdict: Verdict): string {
    if (verdict === "correct" || verdict === "mostly_correct") return "correct";
    if (verdict === "incorrect") return "incorrect";
    return "nudge";
  }

  function practiceStatus(): string {
    if (!batch) return "Ask for a sentence to try again.";
    return "Translate the passage, then grade it.";
  }

  function resetWordLookup(): void {
    lookupQuery = "";
    lookupResult = null;
    lookupError = "";
    lookupBusy = false;
    lookupPickKey = null;
  }

  let lookupCanClear = $derived(
    !lookupBusy && (lookupQuery.trim().length > 0 || lookupResult !== null || lookupError.length > 0),
  );

  async function clearWordLookup(): Promise<void> {
    resetWordLookup();
    await tick();
    document.getElementById("word-lookup")?.focus();
  }

  function lookupModeForSentence(sentence: Sentence): "english" | "dictionary" {
    return sentence.sourceLanguage === "en" ? "english" : "dictionary";
  }

  function showLookupChoices(result: CuratedLookup): boolean {
    if (result.matches.length <= 1) return false;
    const key = result.word?.key;
    return result.matches.some((match) => match.key !== key);
  }

  async function submitWordLookup(event?: SubmitEvent) {
    event?.preventDefault();
    lookupError = "";
    lookupPickKey = null;
    const query = lookupQuery.trim();
    if (!query) {
      lookupResult = null;
      return;
    }
    const sentence = batch?.items[0]?.sentence;
    if (!sentence) return;
    lookupBusy = true;
    try {
      lookupResult = await lookupCuratedWord(query, {
        mode: lookupModeForSentence(sentence),
        context: sentence.sourceLanguage === "en" ? sentence.referenceTranslation : undefined,
      });
      lookupPickKey = lookupResult.word?.key ?? null;
    } catch (err) {
      lookupResult = null;
      lookupError = err instanceof Error ? err.message : "Could not look up that word.";
    } finally {
      lookupBusy = false;
    }
  }

  function selectLookupMatch(match: WordMatch): void {
    if (!lookupResult) return;
    lookupPickKey = match.key;
    const cached =
      lookupResult.word?.key === match.key && lookupResult.word.definitions.length > 0 ? lookupResult.word : null;
    lookupResult = {
      ...lookupResult,
      word: cached ?? {
        key: match.key,
        headword: match.headword,
        definitions: [],
        principal: null,
        principalHighlight: null,
        partOfSpeech: match.partOfSpeech,
        alsoPartOfSpeech: null,
        class: match.class,
        gender: match.gender,
        declension: match.declension,
        conjugation: match.conjugation,
        properNameKind: match.properNameKind,
      },
    };
    if (!cached) void reloadLookupPick(match.key);
  }

  async function reloadLookupPick(key: string): Promise<void> {
    const sentence = batch?.items[0]?.sentence;
    if (!sentence) return;
    lookupBusy = true;
    try {
      const picked = await lookupCuratedWord(key, { mode: "dictionary" });
      if (lookupPickKey !== key || !lookupResult) return;
      if (picked.word) {
        lookupResult = { ...lookupResult, word: picked.word };
      }
    } catch {
      /* keep the table row visible without glosses */
    } finally {
      lookupBusy = false;
    }
  }

  async function requestSentence(event: SubmitEvent) {
    event.preventDefault();
    error = "";

    let request;
    try {
      request = practiceRequest({
        sourceLanguage,
        difficulty,
        count: sentenceCount,
        theme,
        vocabulary,
        notes,
        partsOfSpeech,
        constructions,
        tenses,
      });
    } catch (err) {
      status = "Fix the sentence options, then ask again.";
      error = err instanceof Error ? err.message : "Could not get a sentence.";
      return;
    }

    batch = null;
    resetWordLookup();
    resetGradeReport();
    busy = true;
    status = request.count !== undefined && request.count > 1 ? "Asking for sentences…" : "Asking for a sentence…";
    await tick();
    practiceEl?.scrollIntoView({ block: "center" });

    try {
      const sentences = await generateSentences(request);
      batch = {
        direction: request.direction,
        difficulty: request.difficulty,
        items: sentences.map((sentence) => ({
          sentence,
          translation: "",
          grade: null,
          submitted: false,
        })),
      };
      status = practiceStatus();
      await tick();
      practiceEl?.scrollIntoView({ block: "center" });
      translationEl?.focus({ preventScroll: true });
    } catch (err) {
      status = "Ask for a sentence to try again.";
      error = err instanceof Error ? err.message : "Could not get a sentence.";
    } finally {
      busy = false;
    }
  }

  async function submitGrade() {
    const current = batch?.items[0];
    if (!batch || !current || busy) return;
    const run = ++gradeRun;
    const abort = new AbortController();
    gradeAbort = abort;
    error = "";
    resetGradeReport();
    current.submitted = true;
    current.grade = null;
    busy = true;
    status = "Grading in progress…";
    startGradeCancelWindow();
    await tick();
    practiceEl?.scrollIntoView({ block: "nearest" });

    try {
      const grade = await gradeTranslation(
        {
          direction: batch.direction,
          difficulty: batch.difficulty,
          grading,
          sourceText: current.sentence.sourceText,
          referenceTranslation: current.sentence.referenceTranslation,
          studentTranslation: current.translation,
        },
        abort.signal,
      );
      if (run !== gradeRun) return;
      current.grade = grade;
      status = "Edit the translation and grade again, or ask for a new passage.";
    } catch (err) {
      if (run !== gradeRun || err instanceof TutorRequestCancelled) return;
      const item = batch.items[0];
      if (item) item.grade = null;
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

  async function submitGradeReport(kind: GradeReportKind) {
    const current = batch?.items[0];
    if (!batch || !current?.grade || reportBusy || current.grade.verdict === "needs_attempt") return;

    reportBusy = true;
    reportNotice = "";
    reportIssueUrl = "";

    const payload = {
      kind,
      direction: batch.direction,
      difficulty: batch.difficulty,
      grading,
      sourceText: current.sentence.sourceText,
      referenceTranslation: current.sentence.referenceTranslation,
      studentTranslation: current.translation,
      sentenceId: current.sentence.id,
      comment: reportComment.trim() || undefined,
      grade: {
        score: current.grade.score,
        verdict: current.grade.verdict,
        feedback: current.grade.feedback,
        correctedTranslation: current.grade.correctedTranslation,
        nuanceNotes: current.grade.nuanceNotes,
        errors: current.grade.errors,
      },
    };

    try {
      const result = await fileGradeReport(payload);
      if (result.ok) {
        reportIssueUrl = result.issueUrl;
        reportNotice = `Filed GitHub issue #${result.issueNumber}.`;
        return;
      }
      if (result.code === "not_configured") {
        const url = gradeReportDraftUrl(payload);
        window.open(url, "_blank", "noopener,noreferrer");
        reportNotice = "Reporting is not configured on the server; opened GitHub with a pre-filled issue draft.";
        return;
      }
      reportNotice = result.message;
    } finally {
      reportBusy = false;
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
            <input type="radio" name="sentence-language" value="en" bind:group={sourceLanguage} />
            English
          </label>
          <label>
            <input type="radio" name="sentence-language" value="la" bind:group={sourceLanguage} />
            Latin
          </label>
        </div>
        <p class="hint">{languageHint}</p>
      </fieldset>

      <fieldset disabled={busy}>
        <legend>Difficulty</legend>
        <div class="radios">
          <label>
            <input type="radio" name="sentence-difficulty" value="beginner" bind:group={difficulty} />
            Beginner
          </label>
          <label>
            <input type="radio" name="sentence-difficulty" value="elementary" bind:group={difficulty} />
            Elementary
          </label>
          <label>
            <input type="radio" name="sentence-difficulty" value="intermediate" bind:group={difficulty} />
            Intermediate
          </label>
          <label>
            <input type="radio" name="sentence-difficulty" value="advanced" bind:group={difficulty} />
            Advanced
          </label>
          <label>
            <input type="radio" name="sentence-difficulty" value="expert" bind:group={difficulty} />
            Expert
          </label>
        </div>
        <p class="hint" id="difficulty-hint">{DIFFICULTY_HINT[difficulty]}</p>
      </fieldset>

      <fieldset disabled={busy}>
        <legend>Grading</legend>
        <div class="radios">
          <label>
            <input type="radio" name="grading" value="loose" bind:group={grading} />
            Lenient
          </label>
          <label>
            <input type="radio" name="grading" value="literal" bind:group={grading} />
            Strict
          </label>
        </div>
        <p class="hint" id="grading-hint">{GRADING_HINT[grading]}</p>
      </fieldset>

      <div class="field">
        <label for="theme">Theme</label>
        <input
          id="theme"
          name="theme"
          type="text"
          bind:value={theme}
          disabled={busy}
          maxlength="160"
          autocomplete="off"
          placeholder="daily life in the forum"
          aria-describedby="theme-hint"
        />
        <p class="hint" id="theme-hint">
          Optional. When you add a theme, every sentence will follow it - leave blank and Magister chooses the subject.
        </p>
      </div>

      <div class="field">
        <label for="count">How many</label>
        <select
          id="count"
          class="count numeral"
          name="count"
          bind:value={sentenceCount}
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

      <details class="more">
        <summary>Vocabulary, grammar, and notes</summary>
        <div class="field">
          <label for="vocabulary">Vocabulary</label>
          <input
            id="vocabulary"
            name="vocabulary"
            type="text"
            bind:value={vocabulary}
            disabled={busy}
            maxlength="240"
            autocomplete="off"
            placeholder="puella, hortus, ambulo"
            aria-describedby="vocabulary-hint"
          />
          <p class="hint" id="vocabulary-hint">
            Optional. Blank uses common Wheelock, Cambridge, and Ecce Romani words.
          </p>
        </div>
        <div class="field">
          <label for="parts-of-speech">Parts of speech</label>
          <input
            id="parts-of-speech"
            name="partsOfSpeech"
            type="text"
            bind:value={partsOfSpeech}
            disabled={busy}
            autocomplete="off"
            placeholder="noun, verb"
            aria-describedby="parts-hint"
          />
          <p class="hint" id="parts-hint">Optional. Separate labels with commas.</p>
        </div>
        <div class="field">
          <label for="constructions">Constructions</label>
          <input
            id="constructions"
            name="constructions"
            type="text"
            bind:value={constructions}
            disabled={busy}
            autocomplete="off"
            placeholder="purpose clause, ablative absolute"
            aria-describedby="constructions-hint"
          />
          <p class="hint" id="constructions-hint">Optional. Separate labels with commas.</p>
        </div>
        <div class="field">
          <label for="tenses">Tenses</label>
          <input
            id="tenses"
            name="tenses"
            type="text"
            bind:value={tenses}
            disabled={busy}
            autocomplete="off"
            placeholder="present, imperfect"
            aria-describedby="tenses-hint"
          />
          <p class="hint" id="tenses-hint">Optional. Separate labels with commas.</p>
        </div>
        <div class="field">
          <label for="notes">Notes</label>
          <textarea
            id="notes"
            name="notes"
            bind:value={notes}
            disabled={busy}
            rows="3"
            maxlength="600"
            placeholder="Keep the sentences short."></textarea>
        </div>
      </details>

      <div class="actions">
        <button type="submit" disabled={busy}>
          {sentenceCount !== null && sentenceCount > 1 ? "New sentences" : "New sentence"}
        </button>
      </div>
    </form>

    <p class="status" class:error={error.length > 0} aria-live="polite">{error || status}</p>

    {#if generatingSentence}
      <article class="sentence sentence-loading" bind:this={practiceEl} aria-busy="true" aria-live="polite">
        <p class="kicker">
          {DIRECTION_LABEL[pendingDirection]} · {DIFFICULTY_LABEL[difficulty]} · {GRADING_LABEL[grading]}
        </p>
        <div class="sentence-loading-body">
          <div class="sentence-progress" role="progressbar" aria-label="Generating sentence"></div>
          <p class="sentence-loading-text">
            {sentenceCount !== null && sentenceCount > 1 ? "Composing sentences…" : "Composing your sentence…"}
          </p>
        </div>
      </article>
    {:else if batch}
      {@const item = batch.items[0]}
      {#if item}
        <article class="sentence" bind:this={practiceEl} aria-busy={gradingInProgress}>
          <p class="kicker">
            {DIRECTION_LABEL[batch.direction]} · {DIFFICULTY_LABEL[batch.difficulty]} · {GRADING_LABEL[grading]}
          </p>
          {#if item.sentence.theme}
            <p class="theme">{item.sentence.theme}</p>
          {/if}
          <p class="source">{item.sentence.sourceText}</p>
        </article>

        {#if item.sentence.hints.length > 0}
          <details>
            <summary>Hints</summary>
            <ul>
              {#each item.sentence.hints as hint, hintIndex (hintIndex)}
                <li>{hint}</li>
              {/each}
            </ul>
          </details>
        {/if}

        {#snippet lookupWordCard(word: CuratedLookupWord)}
          {@const metaParts = wordMetaParts(word)}
          <div class="word-lookup-result">
            <p class="word-lookup-head">
              <a lang="la" href={`#word/${encodeURIComponent(word.key)}`} target="_blank" rel="noopener">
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
                {#each metaParts as part, index (part.label)}{#if index > 0}{" · "}{/if}{part.label}{#if part.numeral}{" "}<span
                      class="numeral"
                    >
                      {part.numeral}
                    </span>{/if}{/each}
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
            {#if lookupCanClear}
              <button
                type="button"
                class="secondary word-lookup-clear"
                onclick={() => void clearWordLookup()}
                aria-label="Clear word lookup and hide results"
              >
                Clear lookup
              </button>
            {/if}
          </div>
          <form class="word-lookup-form" onsubmit={submitWordLookup}>
            <label class="visually-hidden" for="word-lookup">Latin or English word</label>
            <input
              id="word-lookup"
              type="text"
              bind:value={lookupQuery}
              disabled={lookupBusy}
              maxlength="80"
              autocomplete="off"
              autocapitalize="off"
              autocorrect="off"
              spellcheck={false}
              writingsuggestions={false}
              lang={item.sentence.sourceLanguage === "la" ? "la" : "en"}
              placeholder={item.sentence.sourceLanguage === "la"
                ? "Type a word from the sentence"
                : "Type an English word from the sentence"}
            />
            <button type="submit" class="secondary" disabled={lookupBusy || lookupQuery.trim().length === 0}>
              {lookupBusy ? "Looking…" : "Look up"}
            </button>
          </form>
          {#if lookupError}
            <p class="word-lookup-note error">{lookupError}</p>
          {:else if lookupResult?.stopword}
            <p class="word-lookup-note">
              Latin has no separate word for that. It is shown by a word ending (case) or left out.
            </p>
          {:else if lookupResult && showLookupChoices(lookupResult)}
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
                  {#each lookupResult.matches as match (match.key)}
                    <tr class:selected={lookupPickKey === match.key}>
                      <td>
                        <button
                          type="button"
                          class="word-lookup-pick"
                          lang="la"
                          disabled={lookupBusy}
                          onclick={() => selectLookupMatch(match)}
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
            {#if lookupResult.word && lookupResult.word.definitions.length > 0}
              {@render lookupWordCard(lookupResult.word)}
            {/if}
          {:else if lookupResult?.word}
            {@render lookupWordCard(lookupResult.word)}
          {:else if lookupResult && lookupQuery.trim().length > 0 && !lookupBusy}
            <p class="word-lookup-note">No custom definition for that word.</p>
          {/if}
        </section>

        {#if !item.submitted}
          <p class="fortune" lang="la">Bonam Fortunam!</p>
        {/if}
        <label for="translation">Your translation</label>
        <textarea
          id="translation"
          bind:this={translationEl}
          value={item.translation}
          oninput={(event) => {
            const current = batch?.items[0];
            if (current) current.translation = event.currentTarget.value;
          }}
          disabled={busy}
          rows={sentenceCount !== null && sentenceCount > 2 ? 8 : 5}
          lang={item.sentence.targetLanguage === "la" ? "la" : "en"}
          spellcheck={item.sentence.targetLanguage === "en"}
          autocorrect={item.sentence.targetLanguage === "en" ? "on" : "off"}
          writingsuggestions={item.sentence.targetLanguage === "en"}
          autocomplete="off"
          autocapitalize="off"
          placeholder={item.sentence.targetLanguage === "la"
            ? "Write the Latin here. Macrons are optional."
            : "Write the English here."}></textarea>

        <div class="actions">
          <button class="secondary" type="button" onclick={submitGrade} disabled={!canGrade}>
            {gradingInProgress ? "Grading…" : "Grade"}
          </button>
          {#if gradingInProgress && gradeCancelSecondsLeft > 0}
            <button
              class="secondary"
              type="button"
              onclick={() => void cancelGrade()}
              aria-label={`Cancel grading and edit your translation (${gradeCancelSecondsLeft} seconds left)`}
            >
              Cancel · {gradeCancelSecondsLeft}s
            </button>
          {/if}
        </div>

        {#if gradingInProgress}
          <div class="grade-loading" aria-live="polite">
            <div class="sentence-loading-body">
              <div class="sentence-progress" role="progressbar" aria-label="Grading translation"></div>
              <p class="sentence-loading-text">Grading in progress…</p>
            </div>
          </div>
        {:else if item.grade}
          <section class="result" aria-live="polite">
            {#if item.grade.motto}
              <h2 class="motto">{item.grade.motto.latin}</h2>
              <p class="gloss">{item.grade.motto.english}</p>
            {:else if item.grade.verdict === "needs_attempt"}
              <h2>Try first</h2>
            {:else}
              <h2>Result</h2>
            {/if}

            {#if item.grade.verdict === "needs_attempt"}
              <p class="nudge">{item.grade.feedback}</p>
            {:else}
              <p class="score {tone(item.grade.verdict)}">
                {item.grade.score} / 10 · {VERDICT_LABEL[item.grade.verdict]}
              </p>
              <p>{item.grade.feedback}</p>
              {#if item.grade.correctedTranslation}
                <p><strong>Answer:</strong> {item.grade.correctedTranslation}</p>
              {/if}
              {#if item.grade.errors.length > 0}
                <p><strong>Issues</strong></p>
                <ul>
                  {#each item.grade.errors as issue, issueIndex (issueIndex)}
                    <li>
                      {#if issue.span}
                        <strong>{issue.span}</strong>:
                      {/if}
                      {issue.issue}{#if issue.fix.trim()}
                        → {issue.fix}{/if}
                    </li>
                  {/each}
                </ul>
              {/if}
              {#if item.grade.nuanceNotes.length > 0}
                <p><strong>Notes</strong></p>
                <ul>
                  {#each item.grade.nuanceNotes as note, noteIndex (noteIndex)}
                    <li>{note}</li>
                  {/each}
                </ul>
              {/if}

              <div class="grade-report">
                <h3>Disagree with this grade?</h3>
                <p class="grade-report-lede">
                  Send your attempt, the answer key, and the tutor’s feedback to the repo as a
                  <code>tutor-grading</code> issue (separate from dictionary data or app bugs).
                </p>
                <p class="grade-report-lede grade-report-public">
                  The issue is public on GitHub: anyone can read your translation and comment. Leave out your name and
                  other personal details.
                </p>
                <label for="report-comment">Optional comment</label>
                <textarea
                  id="report-comment"
                  bind:value={reportComment}
                  rows={3}
                  disabled={reportBusy}
                  placeholder="Why should this grade or answer key be reconsidered?"></textarea>
                <div class="grade-report-actions">
                  <button
                    type="button"
                    class="secondary"
                    disabled={reportBusy}
                    onclick={() => void submitGradeReport("dispute")}
                  >
                    {reportBusy ? "Sending…" : "Dispute grade"}
                  </button>
                  <button
                    type="button"
                    class="secondary"
                    disabled={reportBusy}
                    onclick={() => void submitGradeReport("report")}
                  >
                    {reportBusy ? "Sending…" : "Report grading issue"}
                  </button>
                </div>
                {#if reportNotice}
                  <p class="grade-report-notice" aria-live="polite">
                    {reportNotice}
                    {#if reportIssueUrl}
                      <a href={reportIssueUrl} target="_blank" rel="noopener noreferrer">View issue</a>
                    {/if}
                  </p>
                {/if}
              </div>
            {/if}
          </section>
        {/if}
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

  textarea,
  button,
  input {
    font: inherit;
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

  button:focus-visible,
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

  .grade-report {
    margin-top: 1.25rem;
    padding-top: 1rem;
    border-top: 1px solid var(--line);
  }

  .grade-report h3 {
    margin: 0 0 0.35rem;
    font-size: 1rem;
  }

  .grade-report-lede {
    margin: 0 0 0.75rem;
    color: var(--muted);
    font-size: 0.92rem;
    line-height: 1.45;
  }

  .grade-report-public {
    font-weight: 600;
  }

  .grade-report-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem;
    margin-top: 0.65rem;
  }

  .grade-report-notice {
    margin: 0.75rem 0 0;
    font-size: 0.92rem;
    color: var(--muted);
  }

  .grade-report-notice a {
    margin-left: 0.35rem;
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

  .word-lookup-clear {
    min-height: 2.35rem;
    padding: 0 0.9rem;
    font-size: 0.72rem;
    letter-spacing: 0.1em;
  }

  @media (max-width: 520px) {
    .word-lookup-top {
      flex-direction: column;
      align-items: stretch;
    }

    .word-lookup-clear {
      width: 100%;
    }
  }

  .word-lookup-form {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    align-items: stretch;
  }

  .word-lookup-form input {
    flex: 1 1 12rem;
    min-width: 0;
  }

  .word-lookup-form button {
    flex: 0 0 auto;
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
    font-family: var(--display);
    font-size: 1rem;
    color: var(--accent);
    background: none;
    border: none;
    padding: 0;
    cursor: pointer;
    text-decoration: underline;
    text-underline-offset: 0.12em;
  }

  .word-lookup-pick:disabled {
    opacity: 0.6;
    cursor: wait;
  }
</style>
