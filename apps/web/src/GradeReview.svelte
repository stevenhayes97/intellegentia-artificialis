<!-- The tutor's marking of one translation. -->
<script lang="ts">
  import type { GradeResult, Verdict } from "./api";
  import type { GradedAttempt } from "./grade-report";
  import GradeReportForm from "./GradeReportForm.svelte";

  let { attempt, grade }: { attempt: GradedAttempt; grade: GradeResult } = $props();

  const VERDICT_LABEL: Record<Verdict, string> = {
    correct: "Correct",
    mostly_correct: "Mostly correct",
    partial: "Partial",
    incorrect: "Incorrect",
    needs_attempt: "Needs attempt",
  };

  function tone(verdict: Verdict): string {
    if (verdict === "correct" || verdict === "mostly_correct") return "correct";
    if (verdict === "incorrect") return "incorrect";
    return "nudge";
  }
</script>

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
      <p><strong>Answer:</strong> {grade.correctedTranslation}</p>
    {/if}
    {#if grade.errors.length > 0}
      <p><strong>Issues</strong></p>
      <ul>
        {#each grade.errors as issue, issueIndex (issueIndex)}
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
    {#if grade.nuanceNotes.length > 0}
      <p><strong>Notes</strong></p>
      <ul>
        {#each grade.nuanceNotes as note, noteIndex (noteIndex)}
          <li>{note}</li>
        {/each}
      </ul>
    {/if}

    <GradeReportForm {attempt} {grade} />
  {/if}
</section>

<style>
  .result {
    background: var(--card);
    border-inline: 1px solid var(--line);
    border-bottom: 1px solid var(--line);
    border-radius: var(--radius);
    padding: 1.1rem 1.25rem;
    overflow-wrap: break-word;
  }

  h2 {
    margin: 0 0 0.5rem;
    font-size: 1.15rem;
  }

  .gloss {
    margin: 0;
    font-size: 0.95rem;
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
