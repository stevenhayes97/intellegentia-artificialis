export type Direction = "en-la" | "la-en";

export type GradeLike = {
  score: number;
  verdict: "correct" | "mostly_correct" | "partial" | "incorrect" | "needs_attempt";
  correctedTranslation: string;
  feedback: string;
  nuanceNotes: string[];
  errors: Array<{ span: string; issue: string; fix: string }>;
};

export type Grading = "literal" | "loose";

export type GradeFlexInput = {
  direction: Direction;
  sourceText: string;
  studentTranslation: string;
  referenceTranslation?: string;
  grading?: Grading;
};

type LemmaForms = {
  lemma: string;
  forms: readonly string[];
};

export type LexicalSet = {
  id: string;
  /** Short key used to avoid duplicate nuance notes. */
  ackKey: string;
  /** Accepted at full credit even under strict English→Latin grading (structural alternates). */
  literalEquivalent?: boolean;
  /**
   * Masculine/feminine pair for an English noun that does not mark gender
   * (teacher → magister / magistra). Applies only when the English source
   * carries no gender cue such as he/she/his/her.
   */
  genderPair?: boolean;
  graderHint: string;
  acknowledgment: string;
  successFeedback: string;
  latin: readonly LemmaForms[];
  english: readonly string[];
};

const SING_ENGLISH = ["sing", "sings", "sang", "sung", "singing"] as const;

const CARPO_ENGLISH = [
  "pick",
  "picks",
  "picked",
  "picking",
  "pluck",
  "plucks",
  "plucked",
  "plucking",
  "gather",
  "gathers",
  "gathered",
  "gathering",
  "harvest",
  "harvests",
  "harvested",
  "harvesting",
  "crop",
  "crops",
  "cropped",
  "cropping",
  "seize",
  "seizes",
  "seized",
  "seizing",
  "enjoy",
  "enjoys",
  "enjoyed",
  "enjoying",
  "snatch",
  "snatches",
  "snatched",
  "snatching",
] as const;

/** Common finite and infinitive forms; macrons are stripped before matching. */
const CANO_FORMS = [
  "cano",
  // "canis" / "canes" omitted: also “dog” / “dogs”
  "canit",
  "canimus",
  "canitis",
  "canunt",
  "canebam",
  "canebas",
  "canebat",
  "canebamus",
  "canebatis",
  "canebant",
  "canam",
  "canet",
  "canemus",
  "canetis",
  "canent",
  "cecini",
  "cecinisti",
  "cecinit",
  "cecinimus",
  "cecinistis",
  "cecinerunt",
  "canere",
  "canens",
] as const;

const CANTO_FORMS = [
  "canto",
  "cantas",
  "cantat",
  "cantamus",
  "cantatis",
  "cantant",
  "cantabam",
  "cantabas",
  "cantabat",
  "cantabamus",
  "cantabatis",
  "cantabant",
  "cantabo",
  "cantabis",
  "cantabit",
  "cantabimus",
  "cantabitis",
  "cantabunt",
  "cantavi",
  "cantavisti",
  "cantavit",
  "cantavimus",
  "cantavistis",
  "cantaverunt",
  "cantare",
  "cantans",
] as const;

const CARPO_FORMS = [
  "carpo",
  "carpis",
  "carpit",
  "carpimus",
  "carpitis",
  "carpunt",
  "carpebam",
  "carpebas",
  "carpebat",
  "carpebamus",
  "carpebatis",
  "carpebant",
  "carpam",
  "carpes",
  "carpet",
  "carpemus",
  "carpetis",
  "carpent",
  "carpsi",
  "carpsisti",
  "carpsit",
  "carpsimus",
  "carpsistis",
  "carpserunt",
  "carpere",
  "carpens",
] as const;

/** Standalone Latin words ending in -que that are not the enclitic “and”. */
const NON_ENCLITIC_QUE = new Set([
  "atque",
  "itaque",
  "namque",
  "neque",
  "ubique",
  "undique",
  "usque",
]);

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

/** Second-declension masculine -us forms (amicus, amici, …). */
function usForms(stem: string): string[] {
  return ["us", "i", "o", "um", "e", "orum", "is", "os"].map((ending) => stem + ending);
}

/** Second-declension masculine -er forms that drop the e (magister, magistri, …). */
function erForms(nominative: string, stem: string): string[] {
  return [nominative, ...["i", "o", "um", "orum", "is", "os"].map((ending) => stem + ending)];
}

/** First-declension feminine forms (amica, amicae, …). */
function aForms(stem: string): string[] {
  return ["a", "ae", "am", "arum", "is", "as"].map((ending) => stem + ending);
}

function genderPairSet(options: {
  id: string;
  english: readonly string[];
  gloss: string;
  masculine: LemmaForms;
  feminine: LemmaForms;
}): LexicalSet {
  const { masculine, feminine, gloss } = options;
  const pair = `${masculine.lemma} and ${feminine.lemma}`;
  return {
    id: options.id,
    ackKey: masculine.lemma,
    literalEquivalent: true,
    genderPair: true,
    graderHint:
      `English “${gloss}” does not say whether the person is a man or a woman, and nothing in the sentence says so: ` +
      `accept ${pair} (any case and number) at full credit under strict or lenient grading. ` +
      `Do not mark one wrong because the reference used the other, but still check that adjectives and participles agree with the gender the student chose.`,
    acknowledgment:
      `English “${gloss}” does not show gender, so ${pair} are both correct here; the reference used only one.`,
    successFeedback:
      `Correct. The English does not say whether the ${gloss} is a man or a woman, so ${pair} are both right; the reference is only one valid wording.`,
    latin: [masculine, feminine],
    english: options.english,
  };
}

const GENDER_PAIR_SETS: readonly LexicalSet[] = [
  genderPairSet({
    id: "teacher-magister-magistra",
    english: ["teacher", "teachers"],
    gloss: "teacher",
    masculine: { lemma: "magister", forms: erForms("magister", "magistr") },
    feminine: { lemma: "magistra", forms: aForms("magistr") },
  }),
  genderPairSet({
    id: "friend-amicus-amica",
    english: ["friend", "friends"],
    gloss: "friend",
    masculine: { lemma: "amicus", forms: usForms("amic") },
    feminine: { lemma: "amica", forms: aForms("amic") },
  }),
  genderPairSet({
    id: "student-discipulus-discipula",
    english: ["student", "students", "pupil", "pupils"],
    gloss: "student",
    masculine: { lemma: "discipulus", forms: usForms("discipul") },
    feminine: { lemma: "discipula", forms: aForms("discipul") },
  }),
  genderPairSet({
    id: "slave-servus-serva",
    english: ["slave", "slaves"],
    gloss: "slave",
    masculine: { lemma: "servus", forms: usForms("serv") },
    feminine: { lemma: "serva", forms: aForms("serv") },
  }),
  genderPairSet({
    id: "neighbor-vicinus-vicina",
    english: ["neighbor", "neighbors", "neighbour", "neighbours"],
    gloss: "neighbor",
    masculine: { lemma: "vicinus", forms: usForms("vicin") },
    feminine: { lemma: "vicina", forms: aForms("vicin") },
  }),
];

export const LEXICAL_SETS: readonly LexicalSet[] = [
  {
    id: "sing-cano-canto",
    ackKey: "cano",
    graderHint:
      'This item involves “sing”: accept both cano and canto (e.g. In horto cano and In horto canto for “I sing in the garden”). Do not mark one wrong because the reference used the other.',
    acknowledgment:
      "Both cano and canto are acceptable for “sing.” In horto cano and In horto canto both work.",
    successFeedback:
      "Meaning and grammar are sound. Both cano and canto are correct for “I sing”; the reference is only one valid wording.",
    latin: [
      { lemma: "cano", forms: CANO_FORMS },
      { lemma: "canto", forms: CANTO_FORMS },
    ],
    english: SING_ENGLISH,
  },
  {
    id: "carpo",
    ackKey: "carpo",
    graderHint:
      "This item involves carpo, a broad verb. Accept English renderings that fit the context (pick, pluck, gather, harvest, crop, seize, enjoy, snatch, and close equivalents). Do not insist on a single dictionary gloss.",
    acknowledgment:
      "carpo is a broad verb; pick, pluck, gather, harvest, enjoy, seize, and similar renderings are all acceptable when they fit the context.",
    successFeedback:
      "That English rendering of carpo fits the context. Several translations are valid; the reference is only one of them.",
    latin: [{ lemma: "carpo", forms: CARPO_FORMS }],
    english: CARPO_ENGLISH,
  },
  {
    id: "temporal-then",
    ackKey: "deinde",
    graderHint:
      'English “then” / “next” often maps to deinde, tum, or postea. Accept any of these when the sequence or time sense fits. Do not mark one wrong because the reference used another.',
    acknowledgment:
      "deinde, tum, and postea are all common for English “then” or “next” when the sense fits; the reference used only one.",
    successFeedback:
      "The temporal word fits. deinde, tum, and postea are all textbook ways to render “then”; the reference is only one valid choice.",
    latin: [
      { lemma: "deinde", forms: ["deinde"] },
      { lemma: "tum", forms: ["tum"] },
      { lemma: "postea", forms: ["postea"] },
    ],
    english: ["then", "next", "afterwards", "afterward"],
  },
  {
    id: "et-que",
    ackKey: "et",
    literalEquivalent: true,
    graderHint:
      'For English “and” coordinating nouns or adjectives, accept et (Mater et pater) or enclitic -que (Mater paterque). Do not mark one wrong because the reference used the other when both are grammatical.',
    acknowledgment:
      "Both et and enclitic -que are standard for “and.” Mater et pater and Mater paterque are equally valid when the endings are right.",
    successFeedback:
      "Coordination is correct. et and enclitic -que are both textbook ways to express and; the reference used only one.",
    latin: [{ lemma: "et", forms: ["et"] }],
    english: ["and"],
  },
  ...GENDER_PAIR_SETS,
];

export const GRADE_FLEXIBILITY_CONTEXT =
  "The reference translation is one valid rendering, not the only one. Accept equally correct lexical alternatives when they fit the source meaning and context. Do not mark a student wrong for a near-synonym (cano / canto for “sing”), for et vs enclitic -que when coordinating with “and” (Mater et pater / Mater paterque), or for a contextually valid sense of a broad verb (carpo: pick, pluck, gather, harvest, enjoy, seize, and the like). When the student’s wording and the reference both work, score 9–10, verdict correct, errors empty, and name the alternatives in nuanceNotes. Still mark real errors of case, tense, agreement, construction, or meaning.";

export const GRADE_LITERAL_EN_LA_CONTEXT =
  "Strict grading (English to Latin). Stay close to the source and, when a reference is given, its wording. A near-synonym that keeps the meaning is not fully correct: name the expected word in errors, keep the score at most 8 (mostly_correct) when everything else matches, and set correctedTranslation to the reference. Latin word order may still vary when the endings are right. For coordinating “and,” et and enclitic -que are both fully correct (e.g. Mater et pater and Mater paterque); do not penalize one because the reference used the other. Macrons stay optional. Do not treat cano and canto as interchangeable.";

export const GRADE_LITERAL_LA_EN_CONTEXT =
  "Strict grading (Latin to English). Grade meaning and grammar from the Latin source. The student must render the sentence in normal idiomatic English, not a word-for-word calque. Accept standard English for Latin constructions: dative of possession or reference (e.g. mihi nomen est → “my name is …”), impersonal and interest constructions, partitive and genitive patterns, and similar textbook idioms. When the English faithfully conveys the Latin, score 9–10 with verdict correct even if the wording differs from the reference. Use referenceTranslation as a guide, not a mandatory calque. Still mark wrong meaning, tense, or construction. Macrons stay optional.";

/** @deprecated Use direction-specific constants; kept for tests that import the name. */
export const GRADE_LITERAL_CONTEXT = GRADE_LITERAL_EN_LA_CONTEXT;

const STRICT_EN_LA_NOTE =
  "Strict grading expects the reference Latin wording. A near-synonym keeps the sense but is not a full match.";

export function normalizeOrthography(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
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
  const found: string[] = [];
  for (const entry of set.latin) {
    if (entry.forms.some((form) => tokens.includes(form))) {
      found.push(entry.lemma);
    }
  }
  return found;
}

function englishIn(tokens: readonly string[], set: LexicalSet): string[] {
  return set.english.filter((word) => tokens.includes(word));
}

function allLatinForms(set: LexicalSet): Set<string> {
  return new Set(set.latin.flatMap((entry) => [...entry.forms]));
}

export function detectLexicalHits(input: GradeFlexInput): LexicalHit[] {
  const sourceTokens = tokenize(input.sourceText);
  const studentTokens = tokenize(input.studentTranslation);
  const referenceTokens = tokenize(input.referenceTranslation ?? "");
  const hits: LexicalHit[] = [];
  const englishSourceGendered =
    input.direction === "en-la" && hasEnglishGenderCue(sourceTokens);
  for (const set of LEXICAL_SETS) {
    // The English names the person's gender, so only one Latin form fits:
    // leave the call to the grader.
    if (set.genderPair && (englishSourceGendered || input.direction === "la-en")) {
      continue;
    }
    const latinLemmasInStudent = lemmasIn(studentTokens, set);
    const latinLemmasInReference = lemmasIn(referenceTokens, set);
    const latinInSource = lemmasIn(sourceTokens, set);
    const englishInStudent = englishIn(studentTokens, set);
    const englishInReference = englishIn(referenceTokens, set);
    const englishInSource = englishIn(sourceTokens, set);

    const setIsActive =
      latinInSource.length > 0 ||
      latinLemmasInStudent.length > 0 ||
      latinLemmasInReference.length > 0 ||
      englishInSource.length > 0 ||
      englishInStudent.length > 0 ||
      englishInReference.length > 0;

    if (!setIsActive) {
      continue;
    }

    const studentFits =
      input.direction === "en-la"
        ? latinLemmasInStudent.length > 0 &&
          (englishInSource.length > 0 || latinInSource.length > 0)
        : englishInStudent.length > 0 &&
          (latinInSource.length > 0 || latinLemmasInReference.length > 0);

    const alternativeToReference =
      input.direction === "en-la"
        ? latinLemmasInStudent.length > 0 &&
          latinLemmasInReference.length > 0 &&
          latinLemmasInStudent.some((lemma) => !latinLemmasInReference.includes(lemma))
        : englishInStudent.length > 0 &&
          englishInReference.length > 0 &&
          englishInStudent.some((word) => !englishInReference.includes(word));

    // Broad single-lemma verbs (carpo): any accepted English gloss counts as
    // an alternative even when the reference used a different accepted gloss,
    // or when the reference is missing.
    const broadEnglishAlternative =
      set.latin.length === 1 &&
      input.direction === "la-en" &&
      englishInStudent.length > 0 &&
      (latinInSource.length > 0 || latinLemmasInReference.length > 0) &&
      (englishInReference.length === 0 ||
        englishInStudent.some((word) => !englishInReference.includes(word)));

    hits.push({
      set,
      studentFits,
      alternativeToReference: alternativeToReference || broadEnglishAlternative,
      latinLemmasInStudent,
      latinLemmasInReference,
      englishInStudent,
      englishInReference,
    });
  }

  return hits;
}

function isLiteral(input: GradeFlexInput): boolean {
  return input.grading !== "loose";
}

export const GRADE_ERROR_CONTEXT =
  "For each errors[] item: span is the student's word or phrase; issue is a plain-English explanation (wrong word or meaning, case, tense, missing subject/verb/object, incomplete sentence) - never repeat span alone; fix is the corrected word or short phrase (or the right form). If the attempt is only a fragment, say what is missing.";

export function buildGradeContext(input: GradeFlexInput): string {
  const hits = detectLexicalHits(input);
  if (isLiteral(input)) {
    const parts = [
      input.direction === "la-en" ? GRADE_LITERAL_LA_EN_CONTEXT : GRADE_LITERAL_EN_LA_CONTEXT,
      GRADE_ERROR_CONTEXT,
    ];
    if (input.direction === "en-la") {
      for (const hit of hits) {
        if (hit.set.genderPair) {
          parts.push(hit.set.graderHint);
          continue;
        }
        if (hit.set.literalEquivalent) {
          continue;
        }
        if (hit.studentFits && hit.alternativeToReference) {
          parts.push(
            `The student used different wording from the reference for ${hit.set.ackKey}. Under strict grading that is not a full match.`,
          );
        }
      }
    }
    return parts.join(" ");
  }

  const parts = [GRADE_FLEXIBILITY_CONTEXT, GRADE_ERROR_CONTEXT];
  for (const hit of hits) {
    parts.push(hit.set.graderHint);
  }
  return parts.join(" ");
}

function verdictFromScore(score: number): GradeLike["verdict"] {
  if (score >= 9) return "correct";
  if (score >= 7) return "mostly_correct";
  if (score >= 4) return "partial";
  return "incorrect";
}

function errorTargetsSet(
  error: GradeLike["errors"][number],
  set: LexicalSet,
): boolean {
  const haystack = normalizeOrthography(
    `${error.span} ${error.issue} ${error.fix}`,
  );
  // A real mistake on the gendered noun (wrong case, an adjective that does
  // not agree) stays; only the masculine-vs-feminine choice is forgiven.
  if (
    set.genderPair &&
    /\bagree|\bagreement\b|\bcase\b|\bdeclension\b|\bending\b|\btense\b/.test(
      normalizeOrthography(error.issue),
    )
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
  for (const word of set.english) {
    if (new RegExp(`\\b${word}\\b`).test(haystack)) {
      return true;
    }
  }
  for (const form of allLatinForms(set)) {
    if (new RegExp(`\\b${form}\\b`).test(haystack)) {
      return true;
    }
  }
  return false;
}

function alreadyNotes(notes: string[], ackKey: string): boolean {
  return notes.some((note) => normalizeOrthography(note).includes(ackKey));
}

function literalMiss(
  hit: LexicalHit,
  direction: Direction,
): { span: string; issue: string; fix: string } {
  if (direction === "en-la") {
    const span =
      hit.latinLemmasInStudent.find((lemma) => !hit.latinLemmasInReference.includes(lemma)) ??
      hit.latinLemmasInStudent[0] ??
      hit.set.ackKey;
    const fix = hit.latinLemmasInReference[0] ?? hit.set.latin[0]?.lemma ?? span;
    return {
      span,
      issue: "strict grading expects the reference word, not a near-synonym",
      fix,
    };
  }

  const span =
    hit.englishInStudent.find((word) => !hit.englishInReference.includes(word)) ??
    hit.englishInStudent[0] ??
    hit.set.ackKey;
  const fix = hit.englishInReference[0] ?? span;
  return {
    span,
    issue: "strict grading expects the reference gloss, not another sense",
    fix,
  };
}

/**
 * Literal grading keeps a known synonym from being scored as a full match.
 * The reference wording is the correction when the student chose another word.
 */
function applyLiteralStandard<T extends GradeLike>(grade: T, input: GradeFlexInput): T {
  if (grade.verdict === "needs_attempt") {
    return grade;
  }

  // Strict Latin→English is idiomatic-English strictness in the prompt only.
  if (input.direction === "la-en") {
    return grade;
  }

  const hits = detectLexicalHits(input).filter(
    (hit) => hit.studentFits && hit.alternativeToReference && !hit.set.literalEquivalent,
  );
  if (hits.length === 0) {
    return grade;
  }

  let errors = [...grade.errors];
  const nuanceNotes = [...grade.nuanceNotes];
  let added = false;
  let primary: { span: string; fix: string } | null = null;

  for (const hit of hits) {
    const miss = literalMiss(hit, input.direction);
    if (!errors.some((error) => errorTargetsSet(error, hit.set))) {
      errors.push(miss);
      added = true;
    }
    primary ??= miss;
  }

  if (!nuanceNotes.some((note) => normalizeOrthography(note).includes("strict grading"))) {
    nuanceNotes.push(STRICT_EN_LA_NOTE);
  }

  const onlyLexical = errors.every((error) => hits.some((hit) => errorTargetsSet(error, hit.set)));
  let score = grade.score;
  let verdict = grade.verdict;
  let feedback = grade.feedback;
  let correctedTranslation = grade.correctedTranslation;

  if (onlyLexical) {
    score = 8;
    verdict = "mostly_correct";
  } else if (score > 8) {
    score = 8;
    verdict = verdictFromScore(score);
  }

  if (added && grade.errors.length === 0 && primary) {
    feedback = `The sense is right, but strict grading expects ${primary.fix}, not ${primary.span}.`;
  }

  const reference = input.referenceTranslation?.trim();
  if (reference) correctedTranslation = reference;

  return {
    ...grade,
    score,
    verdict,
    correctedTranslation,
    feedback,
    nuanceNotes,
    errors,
  };
}

function reconcileEquivalentHits<T extends GradeLike>(
  grade: T,
  hits: LexicalHit[],
  input: GradeFlexInput,
): T {
  if (grade.verdict === "needs_attempt" || hits.length === 0) {
    return grade;
  }

  const nuanceNotes = [...grade.nuanceNotes];
  let errors = [...grade.errors];
  let stripped = 0;

  for (const hit of hits) {
    if (!alreadyNotes(nuanceNotes, hit.set.ackKey)) {
      nuanceNotes.push(hit.set.acknowledgment);
    }

    if (!hit.alternativeToReference && hit.set.latin.length > 1) {
      continue;
    }

    const next = errors.filter((error) => {
      if (errorTargetsSet(error, hit.set)) {
        stripped += 1;
        return false;
      }
      return true;
    });
    errors = next;
  }

  let score = grade.score;
  let verdict = grade.verdict;
  let feedback = grade.feedback;
  let correctedTranslation = grade.correctedTranslation;

  if (stripped > 0 && errors.length === 0) {
    score = 10;
    verdict = "correct";
    const primary = hits.find((hit) => hit.alternativeToReference) ?? hits[0];
    feedback = primary.set.successFeedback;
    correctedTranslation = input.studentTranslation.trim();
  } else if (stripped > 0) {
    score = Math.min(10, score + 2 * stripped);
    verdict = verdictFromScore(score);
  } else if (errors.length === 0 && score >= 9) {
    verdict = "correct";
    if (!correctedTranslation.trim()) {
      correctedTranslation = input.studentTranslation.trim();
    }
  }

  return {
    ...grade,
    score,
    verdict,
    correctedTranslation,
    feedback,
    nuanceNotes,
    errors,
  };
}

/**
 * After the model grades, keep known-good synonyms from being marked wrong
 * and make sure nuanceNotes acknowledges that both renderings work.
 * Literal grading does the opposite for those same pairs: a different word
 * is close, not a full mark.
 */
export function applyLexicalFlexibility<T extends GradeLike>(
  grade: T,
  input: GradeFlexInput,
): T {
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
