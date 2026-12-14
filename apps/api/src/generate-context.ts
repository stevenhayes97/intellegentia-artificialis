import { isRecognizedLatinForm } from "./dictionary/form-recognizer.ts";
import { tokenize } from "./lexicon.ts";
import type { Difficulty, GenerateInput } from "./magister.ts";
import { PASSAGE_GENERATE_CONTEXT } from "./passage.ts";
import { buildVocabularyContext, pickLadderScene, type LadderScene } from "./vocabulary-ladder.ts";

type GeneratedSentence = {
  id: string;
  sourceLanguage: "en" | "la";
  sourceText: string;
  referenceTranslation: string;
};

export const GENERATE_DICTIONARY_CONTEXT =
  "Latin in every referenceTranslation (English source) or sourceText (Latin source) must use only Lewis & Short vocabulary from this app's dictionary. Every Latin word must appear as an attested inflected form of a dictionary headword (correct case, number, gender, person, tense, and mood). Do not invent words, stems, or endings that are not in the dictionary - no made-up Neo-Latin or modern calques like beginner apps sometimes use. Lewis & Short headwords that happen to be medieval or later Latin are fine when they are in the file; still prefer the vocabulary ladder's common classical words over rare or modern-sounding lemmas when either works. When the student translates into Latin, the referenceTranslation must be fully grammatical Latin built from those attested forms.";

export const GENERATE_THEME_CONTEXT =
  "When theme is set, treat it as a creative brief, not a caption. Build a concrete miniature scene with people, action, and place; add at least one vivid detail that fits the theme. If the theme is long or lists several ideas, weave them into one coherent moment instead of quoting the theme verbatim, echoing its wording, or reducing it to a bare keyword stub.";

export const GENERATE_VARIETY_CONTEXT =
  "When no theme is set, write an everyday classical vignette built on the scene named below. The scene was picked at random from this request's vocabulary unit, so each request reads differently while staying inside the words the student has met: use its setting and lead character, and choose the other people, verbs, and objects from the unit's words and earlier units. If the lead cannot work with the other constraints, keep the setting and choose a different lead from the same unit.";

/**
 * Beginner/elementary drafts drift to the same sentence frame. The scene's unit already picks
 * which nouns to use; this asks for variety in how the subject is expressed.
 */
export const GENERATE_SUBJECT_VARIETY_CONTEXT =
  "Beginner and elementary items: vary the subject's declension and number, use plural subjects, and sometimes leave a first- or second-person subject implied only by the verb ending (Ambulamus, Videsne). Vary the verb and the object as well, so no two items share the same subject-verb-object frame.";

/**
 * The level rules used to ban every subordinate clause below intermediate, so beginner and
 * elementary passages never met qui. A first-year reading course brings it in within the first
 * chapters, so these levels now ask for one relative clause: in every passage, and in a share of
 * single sentences (the model cannot vary that on its own, so the API decides per request).
 */
export const GENERATE_RELATIVE_CLAUSE_CONTEXT = {
  passage:
    "Relative clause: one sentence of this passage (not every one) has a relative clause with a form of qui, quae, quod that describes a person or thing already in the story, within the level's cases and tenses. Name it in that sentence's hints. Example: Marcus canem habet. Canis quem Marcus amat in horto dormit.",
  single:
    "Relative clause: this sentence has a relative clause with a form of qui, quae, quod that describes one of its nouns, within the level's cases and tenses. Name it in hints. Example: Puella quae in horto sedet rosam carpit.",
} as const;

/** Share of single beginner and elementary sentences that ask for a relative clause. */
export const RELATIVE_CLAUSE_SINGLE_SHARE = 1 / 3;

/**
 * Whether a request asks for a relative clause: every beginner and elementary passage, about a
 * third of single sentences at those levels, never when the student set their own constructions
 * or notes (those decide the grammar). Higher levels already require subordinate clauses.
 */
export function pickRelativeClause(input: GenerateInput, random: () => number = Math.random): boolean {
  if (input.difficulty !== "beginner" && input.difficulty !== "elementary") return false;
  if (input.constructions?.length || input.notes?.trim()) return false;
  if ((input.count ?? 3) > 1) return true;
  return random() < RELATIVE_CLAUSE_SINGLE_SHARE;
}

/**
 * Multi-sentence beginner/elementary drafts used to read as loosely related one-liners. Pick the
 * cast once, then hold it.
 */
export const GENERATE_BEGINNER_PASSAGE_CONTEXT =
  "Beginner passage: choose the cast once and do not change subjects from sentence to sentence. Write it like the opening reading of a first-year textbook chapter. The first sentence introduces one or two characters and a place (Marcus in villa habitat.). Each item is one sentence: never put two sentences in one sourceText. Every later sentence is about those same characters: repeat their name or noun, or let the verb ending carry the subject, and add one small new fact or action that follows from the sentence before. A new person or thing may enter only through its relation to the cast (Marcus canem habet. Canis est magnus.). Link sentences with simple words (et, sed, quoque, tum, deinde, nunc, ibi, saepe, hodie). No sentence should make sense dropped into a different story.";

/**
 * Elementary passages used to share the beginner template above, so the two levels read alike.
 * Same one-cast rule, but the story moves through time with the tenses elementary adds.
 */
export const GENERATE_ELEMENTARY_PASSAGE_CONTEXT =
  "Elementary passage: choose the cast once and do not change subjects from sentence to sentence. Keep one or two characters and one setting for the whole passage, like a reading a few chapters into a first-year textbook. Do not open with a bare introduction such as 'Marcus est puer'; the first sentence already shows the cast doing something. Let the story move through time: what used to happen or was happening (imperfect), what happens now (present), and what happened once and is done (perfect). No future tense. Each sentence adds an action or fact that follows from the one before, linked with words such as tum, deinde, postea, cotidie, heri, subito, sed, et, or -que. Example: Marcus et Iulia in villa avi habitabant. Cotidie in hortum ambulabant et flores carpebant. Heri cum patre ad urbem venerunt.";

/** Intermediate and advanced passages: clauses, not sentence-initial connectives, carry the story. */
export const GENERATE_UPPER_PASSAGE_CONTEXT =
  "Intermediate and advanced passage: one short narrative with the same characters and setting throughout, where subordinate clauses and participles carry the links between events (when, after, because, so that, what someone saw or heard) instead of a string of simple sentences joined by tum or deinde.";

/**
 * What each level must contain. The rules only described intermediate and advanced in one vague
 * line each, so the model wrote beginner-style sentences at every level. Each spec gives a length,
 * the constructions to use, and what separates it from the level below. Sent per request, after
 * the cached system prompt.
 */
export const GENERATE_LEVEL_CONTEXT: Record<Difficulty, string> = {
  beginner:
    "Difficulty beginner: one short clause per sentence, about 3 to 6 Latin words (up to about 8 with a relative clause). Present indicative only, in any person and number; nominative, accusative, and ablative after in or cum; est or sunt with a noun or adjective; simple agreeing adjectives. The one subordinate clause allowed is a short relative clause in the present with qui, quae, quod (nominative) or quem, quam, quod (accusative), or their plurals, right after the noun it describes. No other tenses, no other subordinate clauses, no infinitive or participle constructions. Example: Puella quae in horto sedet rosam carpit.",
  elementary:
    "Difficulty elementary: about 5 to 9 Latin words per sentence, main clauses only (two main clauses joined by et, sed, or -que are fine). Present, imperfect, and perfect indicative (the imperfect for what was going on or used to happen, the perfect for a single completed action), no future; the prepositions in, ad, cum, ab, ex, and de; genitive of possession; dative indirect object. What sets it above beginner: every sentence has at least one of an imperfect or perfect verb, a genitive or dative, a preposition other than in or cum, or two joined clauses, and a passage uses at least one tense besides the present. Relative clauses with qui, quae, quod are allowed in any case (cuius, cui, quo, qua, and the plurals) and in the level's tenses. No other subordinate clauses (quod meaning because, cum, ubi, postquam), no infinitive constructions, no participle phrases. Example: Mercator pueris fabulam de navibus narrabat. Pueri quibus mercator fabulam narrabat ridebant.",
  intermediate:
    "Difficulty intermediate: about 8 to 14 Latin words per sentence, second-year textbook level. Every sentence has at least one subordinate or infinitive construction: a relative clause (qui, quae, quod), a temporal or causal clause with ubi, postquam, quod, or quia, cum with the subjunctive, indirect statement (accusative and infinitive), a purpose clause with ut or ne, an ablative absolute, or a participle phrase. Use the future and pluperfect as well as the present, imperfect, and perfect, and the passive voice where it fits. What sets it above elementary: no sentence is a bare main clause, and a passage uses at least two different constructions. When the student sees English, write English whose Latin rendering needs these constructions. Name each construction in hints. Example: Postquam mercator ad portum venit, nautas qui naves parabant salutavit.",
  advanced:
    "Difficulty advanced: about 12 to 25 Latin words per sentence in the periodic style of Caesar, Cicero, or Livy: subordinate clauses and participle phrases come before the main verb, which usually ends the sentence. Every sentence combines at least two of cum with the subjunctive, ablative absolute, indirect statement or indirect question, purpose or result clause, gerund or gerundive (including the gerundive of obligation), participle phrases, conditional sentences (including contrary to fact), and relative clauses of characteristic, with correct sequence of tenses. Wider classical vocabulary and idiom are welcome, still only dictionary forms. What sets it above intermediate: two or more constructions in every sentence and the subjunctive in most of them. When the student sees English, write English whose Latin rendering needs these constructions. Name each construction in hints. Example: Cum dux audivisset hostes castra movisse, ponte celeriter facto milites trans flumen duxit ut oppidum occuparent.",
};

/** English→Latin: mark invariant singular/plural nouns when number is not obvious from the English surface form. */
export const GENERATE_ENGLISH_NUMBER_MARKING_CONTEXT =
  'English→Latin items: some English nouns look the same in singular and plural (e.g. sheep, fish, deer, moose, trout, species). The student must know the Latin number. When number is not already obvious from English - verb agreement, a/an/the, numerals or quantifiers (one, two, many, several), or other clear syntax - mark the noun in sourceText with an asterisk and the number in parentheses immediately after it, before any punctuation at that word: sheep* (plural), fish* (singular). Example: a verbless phrase like "with sheep" for cum ovibus → "with sheep* (plural)". Do not add the marker when number is clear ("The sheep are grazing", "A fish swims", "two deer run"). The referenceTranslation must use the same number.';

export type LatinValidationIssue = {
  sentenceId: string;
  field: "sourceText" | "referenceTranslation";
  unknownTokens: string[];
};

/** Latin text the student must produce or read for this item. */
export function latinSurface(
  sentence: GeneratedSentence,
): { field: LatinValidationIssue["field"]; text: string } {
  if (sentence.sourceLanguage === "la") {
    return { field: "sourceText", text: sentence.sourceText };
  }
  return { field: "referenceTranslation", text: sentence.referenceTranslation };
}

/** A recognized form, or one with an enclitic particle (-que, -ne, -ve) on it. */
function isKnownLatinToken(token: string): boolean {
  if (isRecognizedLatinForm(token)) return true;
  for (const enclitic of ["que", "ne", "ve"]) {
    const stem = token.slice(0, -enclitic.length);
    if (token.endsWith(enclitic) && stem.length >= 2 && isRecognizedLatinForm(stem)) return true;
  }
  return false;
}

/**
 * Magister often leaves English in `sourceText` even when `sourceLanguage` is `la`.
 * Swap fields when the Latin side is clearly in the wrong slot so dictionary checks pass.
 */
export function rectifyBilingualFields(
  sourceText: string,
  referenceTranslation: string,
  expectedSource: "en" | "la",
): { sourceText: string; referenceTranslation: string } {
  if (!sourceText.trim() || !referenceTranslation.trim()) {
    return { sourceText, referenceTranslation };
  }
  const sourceUnknown = unknownLatinTokens(sourceText).length;
  const refUnknown = unknownLatinTokens(referenceTranslation).length;
  if (expectedSource === "la") {
    if (sourceUnknown > refUnknown && refUnknown === 0 && sourceUnknown > 0) {
      return { sourceText: referenceTranslation, referenceTranslation: sourceText };
    }
  } else if (sourceUnknown < refUnknown && sourceUnknown === 0 && refUnknown > 0) {
    return { sourceText: referenceTranslation, referenceTranslation: sourceText };
  }
  return { sourceText, referenceTranslation };
}

export function unknownLatinTokens(text: string): string[] {
  const seen = new Set<string>();
  const unknown: string[] = [];
  for (const token of tokenize(text)) {
    if (seen.has(token)) continue;
    seen.add(token);
    if (!isKnownLatinToken(token)) {
      unknown.push(token);
    }
  }
  return unknown;
}

export function validateGeneratedSentences(sentences: GeneratedSentence[]): LatinValidationIssue[] {
  const issues: LatinValidationIssue[] = [];
  for (const sentence of sentences) {
    const { field, text } = latinSurface(sentence);
    const unknownTokens = unknownLatinTokens(text);
    if (unknownTokens.length === 0) continue;
    issues.push({ sentenceId: sentence.id, field, unknownTokens });
  }
  return issues;
}

export function formatLatinValidationFeedback(issues: LatinValidationIssue[]): string {
  const parts = issues.map(
    (issue) =>
      `${issue.sentenceId} (${issue.field}): not in the Lewis & Short inflection tables - ${issue.unknownTokens.join(", ")}`,
  );
  return `Regenerate every sentence. Fix the Latin so each word is an attested dictionary form with correct endings. Problems: ${parts.join("; ")}.`;
}

/** User-facing theme from the generate form; echoed in the Magister `context` string. */
export function buildThemeGenerateContext(theme: string): string {
  const trimmed = theme.trim();
  if (!trimmed) return "";
  const label = trimmed.replace(/"/g, "'");
  return `The student requested the practice theme "${label}". Every item must clearly belong to that theme: use concrete, engaging details (people, places, actions, or objects tied to the theme), not generic sentences that could fit any topic. When count is greater than 1, the whole connected passage must express this theme throughout - same setting or narrative thread on-theme, not unrelated one-liners. On each sentence, set the optional theme field to a short label that reflects the request (you may refine wording slightly). Do not ignore the theme or substitute a different subject.`;
}

export type GenerateContextOptions = {
  validationFeedback?: string;
  /** Unit and scene for requests without a theme; defaults to a fresh pick at the request's level. */
  scene?: LadderScene;
  /** Ask for a relative clause; defaults to a fresh pickRelativeClause. */
  relativeClause?: boolean;
};

export function buildGenerateContext(input: GenerateInput, options?: GenerateContextOptions): string {
  const parts = [GENERATE_DICTIONARY_CONTEXT];
  parts.push(
    input.direction === "la-en"
      ? "Put Latin in sourceText (what the student sees) and English in referenceTranslation."
      : "Put English in sourceText (what the student sees) and Latin in referenceTranslation.",
  );
  if (input.direction === "en-la") {
    parts.push(GENERATE_ENGLISH_NUMBER_MARKING_CONTEXT);
  }
  parts.push(GENERATE_LEVEL_CONTEXT[input.difficulty] ?? GENERATE_LEVEL_CONTEXT.beginner);
  const count = input.count ?? 3;
  if (input.difficulty === "beginner" || input.difficulty === "elementary") {
    parts.push(GENERATE_SUBJECT_VARIETY_CONTEXT);
  }
  if (count > 1) {
    parts.push(PASSAGE_GENERATE_CONTEXT);
    if (input.difficulty === "beginner") {
      parts.push(GENERATE_BEGINNER_PASSAGE_CONTEXT);
    } else if (input.difficulty === "elementary") {
      parts.push(GENERATE_ELEMENTARY_PASSAGE_CONTEXT);
    } else {
      parts.push(GENERATE_UPPER_PASSAGE_CONTEXT);
    }
  }
  if (options?.relativeClause ?? pickRelativeClause(input)) {
    parts.push(count > 1 ? GENERATE_RELATIVE_CLAUSE_CONTEXT.passage : GENERATE_RELATIVE_CLAUSE_CONTEXT.single);
  }
  const studentVocabulary = Boolean(input.vocabulary?.trim());
  if (input.theme?.trim()) {
    parts.push(GENERATE_THEME_CONTEXT);
    parts.push(buildThemeGenerateContext(input.theme));
    parts.push(buildVocabularyContext(input.difficulty, { theme: true }));
  } else {
    const { unit, scene } = options?.scene ?? pickLadderScene(input.difficulty);
    parts.push(GENERATE_VARIETY_CONTEXT);
    parts.push(`Scene for this request: ${scene}.`);
    parts.push(buildVocabularyContext(input.difficulty, { unit, studentVocabulary }));
  }
  if (studentVocabulary) {
    parts.push(
      `When possible, include or build around these lemmas: ${input.vocabulary!.trim()}. Still use only attested inflected forms from the dictionary.`,
    );
  }
  if (options?.validationFeedback?.trim()) {
    parts.push(options.validationFeedback.trim());
  }
  return parts.join(" ");
}
