import { foldLatin } from "./dictionary/latin.ts";
import { reconcileVerdictWithScore } from "./grade-scale.ts";
import { tokenize } from "./lexicon.ts";
import type { Direction, GradeError, GradeLike } from "./tutor-types.ts";

export { reconcileVerdictWithScore };

export const GENERIC_GRADE_FEEDBACK = "Review the corrected translation and try again.";

export const CORRECT_GRADE_FEEDBACK = "Your translation matches the reference.";

export type GradePedagogyInput = {
  direction: Direction;
  studentTranslation: string;
  referenceTranslation?: string;
};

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

function lookalikeForSpan(span: string, lookalikes: DeclensionLookalike[]): DeclensionLookalike | null {
  const fold = foldLatin(span);
  return lookalikes.find((hit) => foldLatin(hit.span) === fold) ?? null;
}

function patchDeclensionErrors(errors: GradeError[], lookalikes: DeclensionLookalike[]): GradeError[] {
  if (lookalikes.length === 0) return errors;
  return errors.map((error) => {
    const hit = lookalikeForSpan(error.span, lookalikes);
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

/** English words that differ freely between valid renderings and are not worth a note. */
const ENGLISH_FILLER = new Set(["a", "an", "the"]);

export type WordingDifference = {
  /** Words the student used that the reference does not contain. */
  student: string[];
  /** Words in the reference that the student did not use. */
  reference: string[];
};

function uniqueOrdered(words: readonly string[]): string[] {
  return [...new Set(words)];
}

/**
 * Word-level difference between a correct attempt and the reference, ignoring
 * macrons, case, punctuation, and word order. Null when the wording is the same.
 */
export function wordingDifference(
  direction: Direction,
  studentTranslation: string,
  referenceTranslation: string,
): WordingDifference | null {
  const keep = (token: string) => direction === "en-la" || !ENGLISH_FILLER.has(token);
  const student = tokenize(studentTranslation).filter(keep);
  const reference = tokenize(referenceTranslation).filter(keep);
  const studentSet = new Set(student);
  const referenceSet = new Set(reference);
  const studentOnly = uniqueOrdered(student.filter((token) => !referenceSet.has(token)));
  const referenceOnly = uniqueOrdered(reference.filter((token) => !studentSet.has(token)));
  if (studentOnly.length === 0 && referenceOnly.length === 0) return null;
  return { student: studentOnly, reference: referenceOnly };
}

function claimsReferenceMatch(feedback: string): boolean {
  return feedback.trim() === CORRECT_GRADE_FEEDBACK || /\bmatch(es)? the reference\b/i.test(feedback);
}

function listWords(words: readonly string[]): string {
  return words.join(", ");
}

function describeDifference(diff: WordingDifference): string | null {
  if (diff.student.length === 0 || diff.reference.length === 0) return null;
  if (diff.student.length > 3 || diff.reference.length > 3) return null;
  return `${listWords(diff.student)} where the reference has ${listWords(diff.reference)}`;
}

function alternativeWordingFeedback(diff: WordingDifference): string {
  const detail = describeDifference(diff);
  if (detail) {
    return `Correct. You used ${detail}; both are valid here, so there is more than one right way to translate this.`;
  }
  return "Correct. Your wording differs from the reference, but it is equally valid; there is more than one right way to translate this.";
}

function alternativeWordingNote(diff: WordingDifference): string {
  const detail = describeDifference(diff);
  if (detail) {
    return `Your translation uses ${detail}. Both are correct; the reference is only one valid rendering.`;
  }
  return "Your wording differs from the reference but is equally correct; the reference is only one valid rendering.";
}

function notesMentionDifference(notes: readonly string[], diff: WordingDifference): boolean {
  if (diff.student.length === 0) return notes.length > 0;
  // A note naming the lemma (magistra) covers inflected forms (magistram).
  const sameWord = (word: string, token: string) =>
    word === token || (Math.min(word.length, token.length) >= 4 && (word.startsWith(token) || token.startsWith(word)));
  return notes.some((note) => {
    const tokens = tokenize(note);
    return diff.student.some((word) => tokens.some((token) => sameWord(word, token)));
  });
}

/** Explains a second-declension ending on a fourth-declension noun, when the attempt has one. */
function applyDeclensionAdvice<T extends GradeLike>(grade: T, input: GradePedagogyInput): T {
  const reference = referenceLatin(input, grade);
  const lookalikes = reference ? detectDeclensionLookalikes(input.studentTranslation, reference) : [];
  const primary = lookalikes[0];
  if (!primary) return grade;

  const errors = patchDeclensionErrors(grade.errors, lookalikes);
  const fixAlreadyNoted = grade.nuanceNotes.some((note) => foldLatin(note).includes(foldLatin(primary.fix)));
  return {
    ...grade,
    feedback: isUnhelpfulGradeFeedback(grade.feedback) ? declensionEncouragingFeedback(primary) : grade.feedback,
    errors:
      errors.length > 0 ? errors : [{ span: primary.span, issue: declensionErrorIssue(primary), fix: primary.fix }],
    nuanceNotes: fixAlreadyNoted ? grade.nuanceNotes : [...grade.nuanceNotes, noteForLookalike(primary)],
  };
}

/** Says so when a correct answer is worded differently from the reference. */
function applyWordingAdvice<T extends GradeLike>(grade: T, input: GradePedagogyInput): T {
  const reference = input.referenceTranslation?.trim();
  const diff = reference ? wordingDifference(input.direction, input.studentTranslation, reference) : null;
  const unhelpful = isUnhelpfulGradeFeedback(grade.feedback);
  if (!diff) return unhelpful ? { ...grade, feedback: CORRECT_GRADE_FEEDBACK } : grade;

  return {
    ...grade,
    feedback: unhelpful || claimsReferenceMatch(grade.feedback) ? alternativeWordingFeedback(diff) : grade.feedback,
    nuanceNotes: notesMentionDifference(grade.nuanceNotes, diff)
      ? grade.nuanceNotes
      : [...grade.nuanceNotes, alternativeWordingNote(diff)],
  };
}

/**
 * Replace boilerplate tutor feedback and align errors/notes when the student
 * confused declension classes but had the right case (common with portus-type nouns).
 */
export function applyGradePedagogy<T extends GradeLike>(grade: T, input: GradePedagogyInput): T {
  if (grade.verdict === "needs_attempt") return grade;

  const reconciled = { ...grade, verdict: reconcileVerdictWithScore(grade.verdict, grade.score) };
  const advised = input.direction === "en-la" ? applyDeclensionAdvice(reconciled, input) : reconciled;
  const fullyCorrect = advised.verdict === "correct" && advised.errors.length === 0;
  return fullyCorrect ? applyWordingAdvice(advised, input) : advised;
}
