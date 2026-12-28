import { verdictFromScore } from "./grade-scale.ts";
import { LEXICAL_SETS, type LexicalSet } from "./lexical-sets.ts";
import type { Direction, GradeError, GradeLike, Grading } from "./tutor-types.ts";

export type { GradeLike };

export type GradeFlexInput = {
  direction: Direction;
  sourceText: string;
  studentTranslation: string;
  referenceTranslation?: string;
  grading?: Grading;
};

/** Standalone Latin words ending in -que that are not the enclitic “and”. */
const NON_ENCLITIC_QUE = new Set(["atque", "itaque", "namque", "neque", "ubique", "undique", "usque"]);

/** Enclitic -que on a noun/adjective (e.g. puellaque), not compound pronouns/adverbs. */
export function isEncliticQueToken(token: string): boolean {
  if (!token.endsWith("que") || token.length < 4) {
    return false;
  }
  if (NON_ENCLITIC_QUE.has(token)) {
    return false;
  }
  if (/cunque$/.test(token) || /uisque$/.test(token)) {
    return false;
  }
  return true;
}

export function coordinationLemmas(tokens: readonly string[]): string[] {
  const found: string[] = [];
  if (tokens.includes("et")) {
    found.push("et");
  }
  if (tokens.some(isEncliticQueToken)) {
    found.push("que");
  }
  return found;
}

/** English words that tell the reader a person's gender. */
const ENGLISH_GENDER_CUES = new Set([
  "he",
  "him",
  "his",
  "himself",
  "she",
  "her",
  "hers",
  "herself",
  "female",
  "male",
  "woman",
  "women",
  "lady",
  "ladies",
  "gentleman",
  "gentlemen",
  "mr",
  "mrs",
  "ms",
  "miss",
]);

export function hasEnglishGenderCue(tokens: readonly string[]): boolean {
  return tokens.some((token) => ENGLISH_GENDER_CUES.has(token));
}

export const GRADE_FLEXIBILITY_CONTEXT =
  "The reference translation is one valid rendering, not the only one. Accept equally correct lexical alternatives when they fit the source meaning and context. Do not mark a student wrong for a near-synonym (cano / canto for “sing”), for et vs enclitic -que when coordinating with “and” (Mater et pater / Mater paterque), or for a contextually valid sense of a broad verb (carpo: pick, pluck, gather, harvest, enjoy, seize, and the like). When the student’s wording and the reference both work, score 9–10, verdict correct, errors empty, and name the alternatives in nuanceNotes. Still mark real errors of case, tense, agreement, construction, or meaning.";

export const GRADE_LITERAL_EN_LA_CONTEXT =
  "Strict grading (English to Latin). Stay close to the source and, when a reference is given, its wording. A near-synonym that keeps the meaning is not fully correct: name the expected word in errors, keep the score at most 8 (mostly_correct) when everything else matches, and set correctedTranslation to the reference. Latin word order may still vary when the endings are right. For coordinating “and,” et and enclitic -que are both fully correct (e.g. Mater et pater and Mater paterque); do not penalize one because the reference used the other. Macrons stay optional. Do not treat cano and canto as interchangeable.";

export const GRADE_LITERAL_LA_EN_CONTEXT =
  "Strict grading (Latin to English). Grade meaning and grammar from the Latin source. The student must render the sentence in normal idiomatic English, not a word-for-word calque. Accept standard English for Latin constructions: dative of possession or reference (e.g. mihi nomen est → “my name is …”), impersonal and interest constructions, partitive and genitive patterns, and similar textbook idioms. When the English faithfully conveys the Latin, score 9–10 with verdict correct even if the wording differs from the reference. Use referenceTranslation as a guide, not a mandatory calque. Still mark wrong meaning, tense, or construction. Macrons stay optional.";

const STRICT_EN_LA_NOTE =
  "Strict grading expects the reference Latin wording. A near-synonym keeps the sense but is not a full match.";

export function normalizeOrthography(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

export function tokenize(text: string): string[] {
  return normalizeOrthography(text).match(/[a-z]+/g) ?? [];
}

export type LexicalHit = {
  set: LexicalSet;
  studentFits: boolean;
  alternativeToReference: boolean;
  latinLemmasInStudent: string[];
  latinLemmasInReference: string[];
  englishInStudent: string[];
  englishInReference: string[];
};

function lemmasIn(tokens: readonly string[], set: LexicalSet): string[] {
  if (set.id === "et-que") {
    return coordinationLemmas(tokens);
  }
  return set.latin.filter((entry) => entry.forms.some((form) => tokens.includes(form))).map((entry) => entry.lemma);
}

function englishIn(tokens: readonly string[], set: LexicalSet): string[] {
  return set.english.filter((word) => tokens.includes(word));
}

const wordPatterns = new Map<LexicalSet, RegExp>();

/** Matches any English or Latin word of the set as a whole word; compiled once per set. */
function wordPattern(set: LexicalSet): RegExp {
  let pattern = wordPatterns.get(set);
  if (!pattern) {
    const words = [...set.english, ...set.latin.flatMap((entry) => entry.forms)];
    pattern = new RegExp(`\\b(?:${words.join("|")})\\b`);
    wordPatterns.set(set, pattern);
  }
  return pattern;
}

type Tokens = Record<"source" | "student" | "reference", string[]>;

/** How the attempt and the reference use one set of interchangeable words; null when nothing does. */
function lexicalHit(set: LexicalSet, tokens: Tokens, direction: Direction): LexicalHit | null {
  const latin = {
    source: lemmasIn(tokens.source, set),
    student: lemmasIn(tokens.student, set),
    reference: lemmasIn(tokens.reference, set),
  };
  const english = {
    source: englishIn(tokens.source, set),
    student: englishIn(tokens.student, set),
    reference: englishIn(tokens.reference, set),
  };
  if ([...Object.values(latin), ...Object.values(english)].every((words) => words.length === 0)) return null;

  const latinExpected = latin.source.length > 0 || latin.reference.length > 0;
  const studentFits =
    direction === "en-la"
      ? latin.student.length > 0 && (english.source.length > 0 || latin.source.length > 0)
      : english.student.length > 0 && latinExpected;

  const target = direction === "en-la" ? latin : english;
  const differsFromReference = target.student.some((word) => !target.reference.includes(word));
  // Broad single-lemma verbs (carpo): any accepted English gloss counts as
  // an alternative even when the reference used a different accepted gloss,
  // or when the reference is missing.
  const broadVerb = direction === "la-en" && set.latin.length === 1 && latinExpected;

  return {
    set,
    studentFits,
    alternativeToReference: differsFromReference && (target.reference.length > 0 || broadVerb),
    latinLemmasInStudent: latin.student,
    latinLemmasInReference: latin.reference,
    englishInStudent: english.student,
    englishInReference: english.reference,
  };
}

export function detectLexicalHits(input: GradeFlexInput): LexicalHit[] {
  const tokens: Tokens = {
    source: tokenize(input.sourceText),
    student: tokenize(input.studentTranslation),
    reference: tokenize(input.referenceTranslation ?? ""),
  };
  // When the English names the person's gender, only one Latin form fits:
  // leave the call to the grader.
  const genderIsOpen = input.direction === "en-la" && !hasEnglishGenderCue(tokens.source);
  return LEXICAL_SETS.filter((set) => genderIsOpen || !set.genderPair).flatMap(
    (set) => lexicalHit(set, tokens, input.direction) ?? [],
  );
}

function isLiteral(input: GradeFlexInput): boolean {
  return input.grading !== "loose";
}

export const GRADE_ERROR_CONTEXT =
  "For each errors[] item: span is the student's word or phrase; issue is a plain-English explanation (wrong word or meaning, case, tense, missing subject/verb/object, incomplete sentence) - never repeat span alone; fix is the corrected word or short phrase (or the right form). If the attempt is only a fragment, say what is missing.";

/** The strict-grading hint for one set, or null when it needs none. */
function strictHint(hit: LexicalHit): string | null {
  if (hit.set.genderPair) return hit.set.graderHint;
  if (hit.set.literalEquivalent || !hit.studentFits || !hit.alternativeToReference) return null;
  return `The student used different wording from the reference for ${hit.set.ackKey}. Under strict grading that is not a full match.`;
}

export function buildGradeContext(input: GradeFlexInput): string {
  if (!isLiteral(input)) {
    const hints = detectLexicalHits(input).map((hit) => hit.set.graderHint);
    return [GRADE_FLEXIBILITY_CONTEXT, GRADE_ERROR_CONTEXT, ...hints].join(" ");
  }
  if (input.direction === "la-en") return [GRADE_LITERAL_LA_EN_CONTEXT, GRADE_ERROR_CONTEXT].join(" ");
  const hints = detectLexicalHits(input).flatMap((hit) => strictHint(hit) ?? []);
  return [GRADE_LITERAL_EN_LA_CONTEXT, GRADE_ERROR_CONTEXT, ...hints].join(" ");
}

function errorTargetsSet(error: GradeError, set: LexicalSet): boolean {
  const haystack = normalizeOrthography(`${error.span} ${error.issue} ${error.fix}`);
  // A real mistake on the gendered noun (wrong case, an adjective that does
  // not agree) stays; only the masculine-vs-feminine choice is forgiven.
  if (
    set.genderPair &&
    /\bagree|\bagreement\b|\bcase\b|\bdeclension\b|\bending\b|\btense\b/.test(normalizeOrthography(error.issue))
  ) {
    return false;
  }
  if (haystack.includes(set.ackKey)) {
    return true;
  }
  if (set.id === "et-que") {
    if (/\benclitic\b/.test(haystack) || /\bque\b/.test(haystack)) {
      return true;
    }
    if (tokenize(haystack).some(isEncliticQueToken)) {
      return true;
    }
  }
  return wordPattern(set).test(haystack);
}

function alreadyNotes(notes: string[], ackKey: string): boolean {
  return notes.some((note) => normalizeOrthography(note).includes(ackKey));
}

/** The correction for a near-synonym under strict grading (English to Latin). */
function literalMiss(hit: LexicalHit): GradeError {
  const span =
    hit.latinLemmasInStudent.find((lemma) => !hit.latinLemmasInReference.includes(lemma)) ??
    hit.latinLemmasInStudent[0] ??
    hit.set.ackKey;
  return {
    span,
    issue: "strict grading expects the reference word, not a near-synonym",
    fix: hit.latinLemmasInReference[0] ?? hit.set.latin[0]?.lemma ?? span,
  };
}

/** The highest score under strict grading for an answer that swaps in a near-synonym. */
const STRICT_SYNONYM_MAX_SCORE = 8;

/**
 * Literal grading keeps a known synonym from being scored as a full match.
 * The reference wording is the correction when the student chose another word.
 */
function applyLiteralStandard<T extends GradeLike>(grade: T, input: GradeFlexInput): T {
  // Strict Latin→English is idiomatic-English strictness in the prompt only.
  if (grade.verdict === "needs_attempt" || input.direction === "la-en") return grade;

  const hits = detectLexicalHits(input).filter(
    (hit) => hit.studentFits && hit.alternativeToReference && !hit.set.literalEquivalent,
  );
  if (hits.length === 0) return grade;

  const errors = [...grade.errors];
  for (const hit of hits) {
    if (!errors.some((error) => errorTargetsSet(error, hit.set))) errors.push(literalMiss(hit));
  }

  const strictnessNoted = grade.nuanceNotes.some((note) => normalizeOrthography(note).includes("strict grading"));
  const nuanceNotes = strictnessNoted ? grade.nuanceNotes : [...grade.nuanceNotes, STRICT_EN_LA_NOTE];

  // With nothing else wrong, a near-synonym is always exactly mostly_correct.
  const onlyLexical = errors.every((error) => hits.some((hit) => errorTargetsSet(error, hit.set)));
  const capped = onlyLexical || grade.score > STRICT_SYNONYM_MAX_SCORE;
  const miss = literalMiss(hits[0]!);

  return {
    ...grade,
    score: capped ? STRICT_SYNONYM_MAX_SCORE : grade.score,
    verdict: capped ? verdictFromScore(STRICT_SYNONYM_MAX_SCORE) : grade.verdict,
    correctedTranslation: input.referenceTranslation?.trim() || grade.correctedTranslation,
    feedback:
      grade.errors.length === 0
        ? `The sense is right, but strict grading expects ${miss.fix}, not ${miss.span}.`
        : grade.feedback,
    nuanceNotes,
    errors,
  };
}

/** Drops errors that only object to an accepted alternative, and raises the score to match. */
function reconcileEquivalentHits<T extends GradeLike>(grade: T, hits: LexicalHit[], input: GradeFlexInput): T {
  if (grade.verdict === "needs_attempt" || hits.length === 0) return grade;

  const nuanceNotes = [...grade.nuanceNotes];
  for (const { set } of hits) {
    if (!alreadyNotes(nuanceNotes, set.ackKey)) nuanceNotes.push(set.acknowledgment);
  }

  const forgivable = hits.filter((hit) => hit.alternativeToReference || hit.set.latin.length <= 1);
  const errors = grade.errors.filter((error) => !forgivable.some((hit) => errorTargetsSet(error, hit.set)));
  const forgiven = grade.errors.length - errors.length;
  const attempt = input.studentTranslation.trim();

  if (forgiven > 0 && errors.length === 0) {
    const primary = hits.find((hit) => hit.alternativeToReference) ?? hits[0]!;
    return {
      ...grade,
      score: 10,
      verdict: "correct",
      correctedTranslation: attempt,
      feedback: primary.set.successFeedback,
      nuanceNotes,
      errors,
    };
  }
  if (forgiven > 0) {
    const score = Math.min(10, grade.score + 2 * forgiven);
    return { ...grade, score, verdict: verdictFromScore(score), nuanceNotes, errors };
  }
  if (errors.length === 0 && grade.score >= 9) {
    const correctedTranslation = grade.correctedTranslation.trim() ? grade.correctedTranslation : attempt;
    return { ...grade, verdict: "correct", correctedTranslation, nuanceNotes, errors };
  }
  return { ...grade, nuanceNotes, errors };
}

/**
 * After the model grades, keep known-good synonyms from being marked wrong
 * and make sure nuanceNotes acknowledges that both renderings work.
 * Literal grading does the opposite for those same pairs: a different word
 * is close, not a full mark.
 */
export function applyLexicalFlexibility<T extends GradeLike>(grade: T, input: GradeFlexInput): T {
  if (isLiteral(input)) {
    const structuralHits = detectLexicalHits(input).filter(
      (hit) => hit.set.literalEquivalent && hit.studentFits && hit.alternativeToReference,
    );
    const reconciled = reconcileEquivalentHits(grade, structuralHits, input);
    return applyLiteralStandard(reconciled, input);
  }
  if (grade.verdict === "needs_attempt") {
    return grade;
  }
  const hits = detectLexicalHits(input).filter((hit) => hit.studentFits);
  return reconcileEquivalentHits(grade, hits, input);
}
