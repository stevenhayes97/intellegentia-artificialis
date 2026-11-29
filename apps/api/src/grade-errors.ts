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

function tokenizeLatin(text: string): string[] {
  return text
    .trim()
    .split(/\s+/)
    .map((word) => word.replace(/^[("']+|[)"',.;:!?]+$/g, ""))
    .filter(Boolean);
}

function editDistance(a: string, b: string): number {
  const rows = a.length + 1;
  const cols = b.length + 1;
  const grid: number[][] = Array.from({ length: rows }, () => Array(cols).fill(0));
  for (let i = 0; i < rows; i += 1) grid[i][0] = i;
  for (let j = 0; j < cols; j += 1) grid[0][j] = j;
  for (let i = 1; i < rows; i += 1) {
    for (let j = 1; j < cols; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      grid[i][j] = Math.min(grid[i - 1][j] + 1, grid[i][j - 1] + 1, grid[i - 1][j - 1] + cost);
    }
  }
  return grid[a.length][b.length];
}

/** Common textbook confusions when the model flags a word but gives no explanation. */
const WORD_CHOICE_HINTS: Array<{ student: string; fix: string; issue: string }> = [
  {
    student: "liberos",
    fix: "libros",
    issue:
      "liberōs (accusative plural) means “children”; librōs means “books.” The English here needs “books,” not “children.”",
  },
];

function wordChoiceHint(span: string, replacement: string): string | null {
  const spanNorm = norm(span);
  const replacementNorm = norm(replacement);
  for (const hint of WORD_CHOICE_HINTS) {
    if (spanNorm === hint.student && replacementNorm === hint.fix) return hint.issue;
  }
  return null;
}

/** Guess the corrected token for a flagged span by comparing student and model sentences. */
export function suggestReplacementToken(
  span: string,
  studentTranslation: string,
  correctedTranslation: string,
): string | null {
  const spanNorm = norm(span).replace(/[.,;:!?]+$/g, "");
  if (!spanNorm) return null;

  const studentTokens = tokenizeLatin(studentTranslation);
  const correctedTokens = tokenizeLatin(correctedTranslation);
  if (!studentTokens.includes(span) && !studentTokens.some((t) => norm(t) === spanNorm)) {
    return null;
  }

  const studentSet = new Set(studentTokens.map((t) => norm(t)));
  const missingFromStudent = correctedTokens.filter((t) => !studentSet.has(norm(t)));

  const similarInModel = correctedTokens.find((t) => {
    const tNorm = norm(t);
    return tNorm !== spanNorm && editDistance(tNorm, spanNorm) <= 2;
  });
  if (similarInModel) return similarInModel;

  if (missingFromStudent.length === 1) return missingFromStudent[0];
  return null;
}

/** Replace vague model errors (empty fix, issue repeats span) with student-facing explanations. */
export function polishGradeErrors(
  errors: GradeErrorEntry[],
  ctx: PolishGradeErrorsInput,
): GradeErrorEntry[] {
  const student = ctx.studentTranslation?.trim() ?? "";
  const isSingleWordAttempt = student.length > 0 && !/\s/.test(student);
  const model = ctx.correctedTranslation.trim();

  return errors.map((entry) => {
    let { span, issue, fix } = entry;
    const weakIssue = !issue.trim() || issueRepeatsSpan(issue, span);
    const weakFix = !fix.trim();

    const replacement =
      span && student && model ? suggestReplacementToken(span, student, model) : null;

    if (weakIssue) {
      const homograph = replacement ? wordChoiceHint(span, replacement) : null;
      if (homograph) {
        issue = homograph;
      } else if (isSingleWordAttempt && model) {
        issue =
          "You submitted only one word. The English needs a full sentence with subject, verb, and other parts - check word choice (similar spellings can mean different things) and build the whole clause.";
      } else if (replacement) {
        issue = `"${span}" is not the word the English calls for here - Latin has many similar spellings with different meanings. Use the form that matches the object in the sentence.`;
      } else if (span) {
        issue = `"${span}" does not fit the English meaning or the grammar the sentence needs. Say what is wrong (wrong word, case, tense, or missing pieces) - not the word alone.`;
      } else {
        issue = "Part of the translation does not match the expected meaning or form.";
      }
    }

    if (weakFix) {
      if (replacement && !issueRepeatsSpan(fix, span)) {
        fix = replacement;
      } else if (span && model && !issueRepeatsSpan(fix, span)) {
        fix = `See the model sentence: ${model}`;
      } else if (model) {
        fix = `See the model sentence: ${model}`;
      } else {
        fix = "See the corrected translation above.";
      }
    }

    return { span, issue, fix };
  });
}