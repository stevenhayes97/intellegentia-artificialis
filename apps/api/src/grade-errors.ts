export type GradeErrorEntry = { span: string; issue: string; fix: string };

export type PolishGradeErrorsInput = {
  feedback: string;
  correctedTranslation: string;
  studentTranslation?: string;
};

function norm(value: string): string {
  return value.trim().toLowerCase();
}

function issueRepeatsSpan(issue: string, span: string): boolean {
  const issueNorm = norm(issue);
  const spanNorm = norm(span);
  if (!issueNorm || !spanNorm) return false;
  if (issueNorm === spanNorm) return true;
  return issueNorm.replace(/^["“]|["”]$/g, "") === spanNorm;
}

/** Replace vague model errors (empty fix, issue repeats span) with student-facing explanations. */
export function polishGradeErrors(
  errors: GradeErrorEntry[],
  ctx: PolishGradeErrorsInput,
): GradeErrorEntry[] {
  const student = ctx.studentTranslation?.trim() ?? "";
  const isSingleWordAttempt = student.length > 0 && !/\s/.test(student);

  return errors.map((entry) => {
    let { span, issue, fix } = entry;
    const weakIssue = !issue.trim() || issueRepeatsSpan(issue, span);
    const weakFix = !fix.trim();

    if (weakIssue) {
      if (isSingleWordAttempt && ctx.correctedTranslation) {
        issue =
          "You submitted only one word. The English needs a full sentence with subject, verb, and other parts—check word choice (similar spellings can mean different things) and build the whole clause.";
      } else if (span) {
        issue = `"${span}" does not fit the English meaning or the grammar the sentence needs. Name what is wrong (wrong word, case, tense, or missing pieces)—not the word alone.`;
      } else {
        issue = "Part of the translation does not match the expected meaning or form.";
      }
    }

    if (weakFix) {
      if (span && ctx.correctedTranslation && !issueRepeatsSpan(fix, span)) {
        const model = ctx.correctedTranslation.trim();
        fix = model ? `See the model sentence: ${model}` : "See the corrected translation above.";
      } else if (ctx.correctedTranslation.trim()) {
        fix = `See the model sentence: ${ctx.correctedTranslation.trim()}`;
      } else {
        fix = "See the corrected translation above.";
      }
    }

    return { span, issue, fix };
  });
}