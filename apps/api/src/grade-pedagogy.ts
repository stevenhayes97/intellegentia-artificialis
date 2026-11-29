import { foldLatin } from "./dictionary/latin.ts";
import type { Direction, GradeLike } from "./lexicon.ts";
import { tokenize } from "./lexicon.ts";

export const GENERIC_GRADE_FEEDBACK = "Review the corrected translation and try again.";

export const CORRECT_GRADE_FEEDBACK = "Your translation matches the reference.";

export type GradePedagogyInput = {
  direction: Direction;
  studentTranslation: string;
  referenceTranslation?: string;
};

function verdictFromScore(score: number): GradeLike["verdict"] {
  if (score >= 9) return "correct";
  if (score >= 7) return "mostly_correct";
  if (score >= 4) return "partial";
  return "incorrect";
}

/** When the model sets verdict and score inconsistently, trust the score bands. */
export function reconcileVerdictWithScore(
  verdict: GradeLike["verdict"],
  score: number,
): GradeLike["verdict"] {
  if (verdict === "needs_attempt") return verdict;
  const fromScore = verdictFromScore(score);
  if (verdict === fromScore) return verdict;
  return fromScore;
}

export function isUnhelpfulGradeFeedback(feedback: string): boolean {
  const trimmed = feedback.trim();
  if (!trimmed) return true;
  if (trimmed === GENERIC_GRADE_FEEDBACK) return true;
  return /^review the corrected translation/i.test(trimmed);
}

type DeclensionLookalike = {
  span: string;
  fix: string;
  afterIn: boolean;
};

/**
 * After in + ablative, -o on the student token where the answer has -u often
 * means second-declension ending on a fourth-declension noun (e.g. porto vs portu).
 */
function detectDeclensionLookalikes(studentLatin: string, referenceLatin: string): DeclensionLookalike[] {
  const student = tokenize(studentLatin);
  const reference = tokenize(referenceLatin);
  const hits: DeclensionLookalike[] = [];

  const limit = Math.min(student.length, reference.length);
  for (let index = 0; index < limit; index += 1) {
    const given = student[index];
    const expected = reference[index];
    if (!given || !expected || given === expected) continue;

    const afterIn = index > 0 && student[index - 1] === "in";
    const looksLikeSecondAblOnFourth =
      given.length >= 3 &&
      expected.length >= 3 &&
      given.endsWith("o") &&
      expected.endsWith("u") &&
      given.slice(0, -1) === expected.slice(0, -1);

    if (looksLikeSecondAblOnFourth) {
      hits.push({ span: given, fix: expected, afterIn });
    }
  }

  return hits;
}

function declensionEncouragingFeedback(hit: DeclensionLookalike): string {
  if (hit.afterIn) {
    return (
      `You were very close: after in for location you correctly used the ablative (${hit.span}), ` +
      `but the ending belongs to the wrong declension - not the wrong case. ` +
      `Use ${hit.fix}, not ${hit.span}; many fourth-declension nouns in -us look like second declension ` +
      `(check the genitive before you pick the ending).`
    );
  }
  return (
    `You chose the right grammatical case, but the ending follows the wrong declension: ` +
    `${hit.fix}, not ${hit.span}. Nouns in -us are often fourth declension and are easy to confuse with second.`
  );
}

function declensionErrorIssue(hit: DeclensionLookalike): string {
  if (hit.afterIn) {
    return "correct ablative after in, but second-declension ending on a fourth-declension noun";
  }
  return "correct case, but ending from the wrong declension class";
}

function referenceLatin(input: GradePedagogyInput, grade: GradeLike): string | null {
  const fromRef = input.referenceTranslation?.trim();
  if (fromRef) return fromRef;
  const corrected = grade.correctedTranslation.trim();
  return corrected || null;
}

function normalizeErrorSpan(span: string, lookalikes: DeclensionLookalike[]): DeclensionLookalike | null {
  const fold = foldLatin(span);
  return lookalikes.find((hit) => foldLatin(hit.span) === fold) ?? null;
}

function patchDeclensionErrors(
  errors: GradeLike["errors"],
  lookalikes: DeclensionLookalike[],
): GradeLike["errors"] {
  if (lookalikes.length === 0) return errors;
  return errors.map((error) => {
    const hit = normalizeErrorSpan(error.span, lookalikes);
    if (!hit) return error;
    const blamesCase = /\bcase\b/i.test(error.issue) && !/\bdeclension\b/i.test(error.issue);
    const vague = error.issue.length < 12 || blamesCase;
    if (!vague) return error;
    return {
      ...error,
      issue: declensionErrorIssue(hit),
      fix: hit.fix,
    };
  });
}

function noteForLookalike(hit: DeclensionLookalike): string {
  return (
    `Fourth-declension ablative singular ${hit.fix}; ${hit.span} is the second-declension ending ` +
    `on the same stem. Many nouns in -us are fourth declension - use the genitive to tell them from second.`
  );
}

/**
 * Replace boilerplate tutor feedback and align errors/notes when the student
 * confused declension classes but had the right case (common with portus-type nouns).
 */
export function applyGradePedagogy<T extends GradeLike>(grade: T, input: GradePedagogyInput): T {
  if (grade.verdict === "needs_attempt") return grade;

  const verdict = reconcileVerdictWithScore(grade.verdict, grade.score);
  let feedback = grade.feedback;
  let errors = grade.errors;
  let nuanceNotes = grade.nuanceNotes;

  if (input.direction === "en-la") {
    const ref = referenceLatin(input, grade);
    if (ref) {
      const lookalikes = detectDeclensionLookalikes(input.studentTranslation, ref);
      if (lookalikes.length > 0) {
        errors = patchDeclensionErrors(errors, lookalikes);
        const primary = lookalikes[0];
        if (isUnhelpfulGradeFeedback(feedback)) {
          feedback = declensionEncouragingFeedback(primary);
        }
        const note = noteForLookalike(primary);
        if (!nuanceNotes.some((entry) => foldLatin(entry).includes(foldLatin(primary.fix)))) {
          nuanceNotes = [...nuanceNotes, note];
        }
        if (errors.length === 0) {
          errors = [
            {
              span: primary.span,
              issue: declensionErrorIssue(primary),
              fix: primary.fix,
            },
          ];
        }
      }
    }
  }

  if (
    verdict === "correct" &&
    errors.length === 0 &&
    isUnhelpfulGradeFeedback(feedback)
  ) {
    feedback = CORRECT_GRADE_FEEDBACK;
  }

  return {
    ...grade,
    verdict,
    feedback,
    errors,
    nuanceNotes,
  };
}