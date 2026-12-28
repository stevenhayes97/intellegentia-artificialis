/**
 * Words the grader treats as interchangeable: near-synonyms (cano / canto), broad verbs (carpo),
 * and masculine/feminine pairs. Data only; lexicon.ts applies it to a grade.
 */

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
    acknowledgment: `English “${gloss}” does not show gender, so ${pair} are both correct here; the reference used only one.`,
    successFeedback: `Correct. The English does not say whether the ${gloss} is a man or a woman, so ${pair} are both right; the reference is only one valid wording.`,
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
      "This item involves “sing”: accept both cano and canto (e.g. In horto cano and In horto canto for “I sing in the garden”). Do not mark one wrong because the reference used the other.",
    acknowledgment: "Both cano and canto are acceptable for “sing.” In horto cano and In horto canto both work.",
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
      "English “then” / “next” often maps to deinde, tum, or postea. Accept any of these when the sequence or time sense fits. Do not mark one wrong because the reference used another.",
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
      "For English “and” coordinating nouns or adjectives, accept et (Mater et pater) or enclitic -que (Mater paterque). Do not mark one wrong because the reference used the other when both are grammatical.",
    acknowledgment:
      "Both et and enclitic -que are standard for “and.” Mater et pater and Mater paterque are equally valid when the endings are right.",
    successFeedback:
      "Coordination is correct. et and enclitic -que are both textbook ways to express and; the reference used only one.",
    latin: [{ lemma: "et", forms: ["et"] }],
    english: ["and"],
  },
  ...GENDER_PAIR_SETS,
];
