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
 * Who the sentences are about. Without a choice from the API, almost every passage came out in
 * the third person: the passage rules and their examples name a cast ("Marcus in villa habitat"),
 * and only four beginner leads were "I", "we", or "you", so elementary and higher levels never
 * practised the first or second person. Like the relative clause, the API decides per request.
 * The full rule is in the cached system prompt (`.cursor/skills/magister/SKILL.md`, "Point of
 * view"); a request only names the person.
 */
export type NarratorPerson = "1sg" | "1pl" | "2sg" | "2pl";

export const NARRATOR_PERSONS: readonly NarratorPerson[] = ["1sg", "1pl", "2sg", "2pl"];

/** Share of requests, at every level, that get a first- or second-person point of view. */
export const NARRATOR_PERSON_SHARE = 1 / 3;

export const GENERATE_PERSON_CONTEXT: Record<NarratorPerson, string> = {
  "1sg":
    "Point of view: first person singular. The speaker (ego) is the scene's lead, telling their own story; follow the point-of-view rule.",
  "1pl":
    "Point of view: first person plural. The speakers (nos) are the scene's lead and the people with them; follow the point-of-view rule.",
  "2sg":
    "Point of view: second person singular. The sentences speak to one listener (tu), the scene's lead; follow the point-of-view rule.",
  "2pl":
    "Point of view: second person plural. The sentences speak to several listeners (vos), the scene's lead and the people with them; follow the point-of-view rule.",
};

/** English "you" hides its number, so English→Latin second-person items mark it. */
export const GENERATE_ENGLISH_YOU_MARKING_CONTEXT =
  'English "you" does not show number: mark it in sourceText as the point-of-view rule says, you* (singular) or you* (plural), unless the English already makes the number clear.';

/** The four ladder leads that are already a person ("I, the speaker (first person singular)"). */
const LEAD_PERSON: ReadonlyArray<[RegExp, NarratorPerson]> = [
  [/\(first person singular\)/, "1sg"],
  [/\(first person plural\)/, "1pl"],
  [/\(second person singular\)/, "2sg"],
  [/\(second person plural\)/, "2pl"],
];

/** The person a ladder scene's lead already is, if any. */
export function personOfScene(scene: string): NarratorPerson | null {
  for (const [pattern, person] of LEAD_PERSON) {
    if (pattern.test(scene)) return person;
  }
  return null;
}

/**
 * The point of view for a request: the lead's own person when the ladder scene's lead is "I",
 * "we", or "you", otherwise first or second person in about a third of requests at every level.
 * Never when the student set a theme, constructions, or notes: those are theirs to steer.
 */
export function pickNarratorPerson(
  input: GenerateInput,
  scene?: LadderScene,
  random: () => number = Math.random,
): NarratorPerson | null {
  if (input.theme?.trim() || input.constructions?.length || input.notes?.trim()) return null;
  const fromLead = scene ? personOfScene(scene.scene) : null;
  if (fromLead) return fromLead;
  if (random() >= NARRATOR_PERSON_SHARE) return null;
  return NARRATOR_PERSONS[Math.min(NARRATOR_PERSONS.length - 1, Math.floor(random() * NARRATOR_PERSONS.length))]!;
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

/** Intermediate and higher passages: clauses, not sentence-initial connectives, carry the story. */
export const GENERATE_UPPER_PASSAGE_CONTEXT =
  "Intermediate and higher passage: one short narrative with the same characters and setting throughout, where the level's subordinate clauses (and participles, from advanced on) carry some of the links between events (when, after, because, so that, what someone saw or heard) instead of a string of simple sentences joined by tum or deinde.";

/**
 * What each level must contain. Each level builds on the one below: a spec names only the
 * grammar the level adds, and everything from earlier levels stays in use. Five levels keep
 * each step to a small chunk of new grammar. Sent per request, after the cached system prompt.
 */
export const GENERATE_LEVEL_CONTEXT: Record<Difficulty, string> = {
  beginner:
    "Difficulty beginner: one short clause per sentence, about 3 to 6 Latin words (up to about 8 with a relative clause). Present indicative only, in any person and number; nominative, accusative, and ablative after in or cum; est or sunt with a noun or adjective; simple agreeing adjectives. The one subordinate clause allowed is a short relative clause in the present with qui, quae, quod (nominative) or quem, quam, quod (accusative), or their plurals, right after the noun it describes. No other tenses, no other subordinate clauses, no infinitive or participle constructions. Example: Puella quae in horto sedet rosam carpit.",
  elementary:
    "Difficulty elementary: about 4 to 8 Latin words per sentence. Everything from beginner, plus these new points: the imperfect and perfect indicative (the imperfect for what was going on or used to happen, the perfect for a single completed action); the genitive of possession; the prepositions ad, ab, ex, and de; two main clauses joined by et, sed, or -que. Relative clauses with qui, quae, quod are allowed as at beginner (nominative or accusative), now in the level's tenses. Not yet: no future, no dative, no other subordinate clauses (quod meaning because, cum, ubi, postquam), no infinitive constructions, no participle phrases. Example: Filia mercatoris ex oppido ad portum ambulabat.",
  intermediate:
    "Difficulty intermediate: about 6 to 12 Latin words per sentence. Everything from elementary, plus these new points: the future and pluperfect indicative; the dative of the indirect object; relative clauses in any case (cuius, cui, quo, qua, and the plurals); temporal and causal clauses in the indicative with ubi, postquam, quod (because), or quia; the complementary infinitive (possum, volo, debeo with an infinitive). Not yet: no passive, no participles or ablative absolute, no indirect statement, no subjunctive. When the student sees English, write English whose Latin rendering needs the new points it uses, and name each construction in hints. Example: Postquam mercator ad portum venit, nautas qui naves parabant salutavit.",
  advanced:
    "Difficulty advanced: about 8 to 14 Latin words per sentence. Everything from intermediate, plus these new points: the passive voice; the future perfect; participles (present active, perfect passive) and participle phrases; the ablative absolute; indirect statement (accusative and infinitive); and the first subjunctive clauses: cum with the subjunctive, and purpose clauses with ut or ne. Not yet: no result clauses, indirect questions, subjunctive conditionals, gerunds or gerundives, and no periodic style. When the student sees English, write English whose Latin rendering needs the new points it uses, and name each construction in hints. Example: Nave parata, mercator nautis dixit tempestatem venire.",
  expert:
    "Difficulty expert: about 12 to 25 Latin words per sentence. Everything from advanced, plus these new points: the periodic style of Caesar, Cicero, or Livy (subordinate clauses and participle phrases come before the main verb, which usually ends the sentence); result clauses; indirect questions; conditional sentences (including contrary to fact); gerunds and gerundives (including the gerundive of obligation); relative clauses of characteristic; correct sequence of tenses. A sentence that carries the new points combines two or more constructions. Wider classical vocabulary and idiom are welcome, still only dictionary forms. When the student sees English, write English whose Latin rendering needs these constructions, and name each construction in hints. Example: Cum dux audivisset hostes castra movisse, ponte celeriter facto milites trans flumen duxit ut oppidum occuparent.",
};

/**
 * Every level above beginner once had to show its new grammar in every sentence, so each
 * passage read as a drill of one pattern and a step up meant no familiar sentences at all.
 * Now about half the sentences carry the new points and the rest are review.
 */
export const GENERATE_NEW_AND_REVIEW_CONTEXT =
  "New grammar and review: in a passage, about half the sentences use one of this level's new points (two at most in one sentence), spread through the passage and not in every sentence. The other sentences use only grammar from earlier levels, still at this level's length and with its vocabulary. Vary which new point appears so no sentence pattern repeats. A single sentence (count 1) uses one of the level's new points.";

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
  /** Point of view; null for none, undefined for a fresh pickNarratorPerson. */
  person?: NarratorPerson | null;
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
  if (input.difficulty !== "beginner") {
    parts.push(GENERATE_NEW_AND_REVIEW_CONTEXT);
  }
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
  const ladderScene = input.theme?.trim() ? undefined : (options?.scene ?? pickLadderScene(input.difficulty));
  const person = options?.person !== undefined ? options.person : pickNarratorPerson(input, ladderScene);
  const studentVocabulary = Boolean(input.vocabulary?.trim());
  if (!ladderScene) {
    parts.push(GENERATE_THEME_CONTEXT);
    parts.push(buildThemeGenerateContext(input.theme ?? ""));
    parts.push(buildVocabularyContext(input.difficulty, { theme: true }));
  } else {
    const { unit, scene } = ladderScene;
    parts.push(GENERATE_VARIETY_CONTEXT);
    parts.push(`Scene for this request: ${scene}.`);
    parts.push(buildVocabularyContext(input.difficulty, { unit, studentVocabulary }));
  }
  // After the scene, so "the scene's lead" already has a referent.
  if (person) {
    parts.push(GENERATE_PERSON_CONTEXT[person]);
    if (input.direction === "en-la" && (person === "2sg" || person === "2pl")) {
      parts.push(GENERATE_ENGLISH_YOU_MARKING_CONTEXT);
    }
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
