<!-- Files a public GitHub issue when the reader disagrees with a grade. -->
<script lang="ts">
  import { fileGradeReport, type GradeResult } from "./api";
  import Button from "./Button.svelte";
  import { gradeReportDraftUrl, type GradedAttempt, type GradeReportKind } from "./grade-report";

  let { attempt, grade }: { attempt: GradedAttempt; grade: GradeResult } = $props();

  let comment = $state("");
  let busy = $state(false);
  let notice = $state("");
  let issueUrl = $state("");

  async function sendReport(kind: GradeReportKind) {
    if (busy) return;
    busy = true;
    notice = "";
    issueUrl = "";

    const { score, verdict, feedback, correctedTranslation, nuanceNotes, errors } = grade;
    const payload = {
      kind,
      ...attempt,
      comment: comment.trim() || undefined,
      grade: { score, verdict, feedback, correctedTranslation, nuanceNotes, errors },
    };

    try {
      const result = await fileGradeReport(payload);
      if (result.ok) {
        issueUrl = result.issueUrl;
        notice = `Filed GitHub issue #${result.issueNumber}.`;
      } else if (result.code === "not_configured") {
        window.open(gradeReportDraftUrl(payload), "_blank", "noopener,noreferrer");
        notice = "Reporting is not configured on the server; opened GitHub with a pre-filled issue draft.";
      } else {
        notice = result.message;
      }
    } finally {
      busy = false;
    }
  }
</script>

<div class="grade-report">
  <h3>Disagree with this grade?</h3>
  <p class="grade-report-lede">
    Send your attempt, the answer key, and the tutor’s feedback to the repo as a
    <code>tutor-grading</code> issue (separate from dictionary data or app bugs).
  </p>
  <p class="grade-report-lede grade-report-public">
    The issue is public on GitHub: anyone can read your translation and comment. Leave out your name and other personal
    details.
  </p>
  <label for="report-comment">Optional comment</label>
  <textarea
    id="report-comment"
    bind:value={comment}
    rows={3}
    disabled={busy}
    placeholder="Why should this grade or answer key be reconsidered?"></textarea>
  <div class="grade-report-actions">
    <Button type="button" secondary disabled={busy} onclick={() => void sendReport("dispute")}>
      {busy ? "Sending…" : "Dispute grade"}
    </Button>
    <Button type="button" secondary disabled={busy} onclick={() => void sendReport("report")}>
      {busy ? "Sending…" : "Report grading issue"}
    </Button>
  </div>
  {#if notice}
    <p class="grade-report-notice" aria-live="polite">
      {notice}
      {#if issueUrl}
        <a href={issueUrl} target="_blank" rel="noopener noreferrer">View issue</a>
      {/if}
    </p>
  {/if}
</div>

<style>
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

  label {
    display: block;
    font-size: 0.95rem;
    margin-bottom: 0.35rem;
  }

  textarea {
    width: 100%;
    min-height: 7rem;
    padding: 0.55rem 0.8rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background-color: var(--card);
    color: var(--ink);
    resize: vertical;
  }

  textarea:focus-visible {
    border-color: var(--accent);
    outline: 2px solid var(--accent);
    outline-offset: 2px;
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
</style>
