import { entriesWithForm, entriesWithImperative } from "./dictionary/form-index.ts";
import { foldLatin } from "./dictionary/latin.ts";
import { tokenize } from "./lexicon.ts";
import type { Difficulty } from "./tutor-types.ts";
import { VOCABULARY_UNITS, lastUnitNumber } from "./vocabulary-ladder.ts";

/**
 * Measures how closely generated Latin keeps to the vocabulary ladder. Log only: nothing here
 * rejects or retries a passage (each retry is a full paid call), it reports which words came
 * from a later level or from off the ladder so the rules or the word lists can be tuned.
 *
 * A word is matched to its headword through the dictionary's paradigm tables, so `duxit`
 * counts as `duco`. Forms the tables leave out (infinitives, participles, adverbs) go through
 * a few ending rules; whatever still has no headword is reported as unresolved, never as off
 * the ladder.
 */

/**
 * Words the rules let every level use without listing them: pronouns, prepositions,
 * conjunctions, common particles and adverbs, and the irregular verbs `sum`, `possum`, `eo`,
 * `volo`, `nolo`, `malo`. Headwords (inflected forms resolve to them) and indeclinable forms.
 */
const FUNCTION_WORDS = new Set(
  [
    // pronouns and pronominal adjectives
    "ego nos tu vos sui se is hic ille iste ipse idem qui quis quisque quidam aliquis quisquam",
    "uter uterque nemo nihil nil noster vester alius alter nullus ullus solus ceteri ambo",
    // irregular verbs
    "sum possum eo volo nolo malo",
    // prepositions
    "a ab abs ad ante apud circum contra cum de e ex in infra inter intra iuxta ob per post prae",
    "praeter pro prope propter sine sub super supra trans ultra usque secundum",
    // conjunctions
    "et atque ac que sed aut vel ve nec neque autem enim nam igitur itaque ergo tamen at si nisi",
    "ut uti ne quod quia quoniam dum donec postquam antequam priusquam quamquam etsi etiamsi",
    "simul sicut velut quasi an utrum num nonne",
    // question words, particles, and common adverbs
    "non haud iam tam quam ita sic tum tunc nunc ibi ubi inde unde quo cur quando quomodo quare",
    "etiam quoque vero immo semper numquam umquam saepe iterum rursus mox modo solum tantum vix",
    "paene valde magis maxime minus minime plus multum parum satis nimis ecce o heu certe",
    "fortasse forte statim diu",
  ]
    .join(" ")
    .split(" "),
);

/** Headword (folded, without the homograph number) to the unit that introduces it. */
const LADDER_UNIT = new Map<string, number>();
for (const unit of VOCABULARY_UNITS) {
  for (const word of unit.words) LADDER_UNIT.set(foldLatin(word), unit.number);
}

function lemmaOf(entryKey: string): string {
  return foldLatin(entryKey).replace(/[0-9]+$/, "");
}

/** Proper names: an entry whose key is capitalized (Roma, Athenae, Marcus2). */
function isNameEntry(entryKey: string): boolean {
  return /^\p{Lu}/u.test(entryKey);
}

function entriesFor(form: string): readonly string[] {
  const found = entriesWithForm(form);
  return found.length > 0 ? found : entriesWithImperative(form);
}

/**
 * Forms the paradigm grids leave out entirely, rewritten to a form they hold:
 * infinitives (`venire` → `venit`, `movisse` → `movit`), present participles
 * (`currentes` → `curret`), and adverbs (`fortiter` → `fortis`, `prudenter` → `prudens`).
 */
function fallbackForms(token: string): string[] {
  const forms: string[] = [];
  if (token.endsWith("isse")) forms.push(`${token.slice(0, -4)}it`);
  if (token.endsWith("re")) forms.push(`${token.slice(0, -2)}t`);
  const participle = /^(.+?)(?:ns|nt(?:is|i|em|e|es|ia|ium|ibus))$/.exec(token);
  if (participle) forms.push(`${participle[1]}t`);
  if (token.endsWith("iter")) forms.push(`${token.slice(0, -4)}is`);
  if (token.endsWith("nter")) forms.push(`${token.slice(0, -4)}ns`);
  return forms;
}

/**
 * Perfect participles: the tables hold the nominative (`factus`, from `factus sum`) but not the
 * other cases, so `facto` or `motos` is also tried as `factus` or `motus`.
 */
function participleNominative(token: string): string | null {
  const match = /^(.{3,}?[ts])(a|um|i|ae|o|os|as|is|orum|arum|e)$/.exec(token);
  return match ? `${match[1]}us` : null;
}

function headwordsFor(token: string): string[] {
  const participle = participleNominative(token);
  let entries: readonly string[] = [...entriesFor(token), ...(participle ? entriesFor(participle) : [])];
  if (entries.length === 0) {
    for (const form of fallbackForms(token)) {
      entries = entriesFor(form);
      if (entries.length > 0) break;
    }
  }
  return [...entries];
}

export type LadderWord = { word: string; lemma: string; unit: number };

export type LadderCoverage = {
  difficulty: Difficulty;
  /** The last unit a student at this level has met. */
  ceiling: number;
  /** Distinct Latin words checked. */
  words: number;
  /** Words from a unit after the level's ceiling. */
  aboveLevel: LadderWord[];
  /** Words whose headwords are on no unit of the ladder. */
  offLadder: Array<{ word: string; lemmas: string[] }>;
  /** Words with no headword in the tables, even after the ending rules. */
  unresolved: string[];
};

/**
 * Classify each distinct word of `text` against the ladder at `difficulty`. A word is fine when
 * any of its possible headwords is a function word, a proper name, a lemma the student asked
 * for, or a ladder word at or below the level. A homograph counts for the earliest unit it
 * could belong to (`avi` is avus, unit 1, before avis).
 */
export function ladderCoverage(
  text: string,
  difficulty: Difficulty,
  options: { studentLemmas?: readonly string[] } = {},
): LadderCoverage {
  const ceiling = lastUnitNumber(difficulty);
  const student = new Set((options.studentLemmas ?? []).map((lemma) => foldLatin(lemma.trim())));
  const coverage: LadderCoverage = { difficulty, ceiling, words: 0, aboveLevel: [], offLadder: [], unresolved: [] };
  const seen = new Set<string>();
  for (const raw of tokenize(text)) {
    const token = foldLatin(raw);
    if (seen.has(token)) continue;
    seen.add(token);
    coverage.words += 1;
    if (FUNCTION_WORDS.has(token) || student.has(token)) continue;
    const direct = LADDER_UNIT.get(token);
    if (direct !== undefined && direct <= ceiling) continue;

    const entries = headwordsFor(token);
    if (entries.length === 0) {
      // A ladder adverb or indeclinable that the tables do not inflect (celeriter, cotidie).
      if (direct !== undefined) coverage.aboveLevel.push({ word: token, lemma: token, unit: direct });
      else coverage.unresolved.push(token);
      continue;
    }
    const lemmas = [...new Set(entries.map(lemmaOf))];
    if (lemmas.some((lemma) => FUNCTION_WORDS.has(lemma) || student.has(lemma))) continue;
    const units = lemmas.flatMap((lemma) => {
      const unit = LADDER_UNIT.get(lemma);
      return unit === undefined ? [] : [{ lemma, unit }];
    });
    const earliest = units.sort((a, b) => a.unit - b.unit)[0];
    if (earliest && earliest.unit <= ceiling) continue;
    if (entries.some(isNameEntry)) continue;
    if (earliest) coverage.aboveLevel.push({ word: token, lemma: earliest.lemma, unit: earliest.unit });
    else coverage.offLadder.push({ word: token, lemmas });
  }
  return coverage;
}

const LOG_LIST_LIMIT = 20;

/**
 * One log record for a generated passage: the level, the featured unit, whether a theme or the
 * student's own vocabulary was in play (both are allowed to leave the ladder), and the words
 * from a later level or off the ladder.
 */
export function ladderCoverageLog(
  latinTexts: readonly string[],
  input: { difficulty: Difficulty; theme?: string; vocabulary?: string },
  unit?: { number: number; title: string },
): Record<string, string | number | boolean | null> {
  const studentLemmas = input.vocabulary?.split(/[\s,;]+/).filter(Boolean) ?? [];
  const coverage = ladderCoverage(latinTexts.join(" "), input.difficulty, { studentLemmas });
  return {
    difficulty: coverage.difficulty,
    ceiling: coverage.ceiling,
    unit: unit ? `${unit.number} ${unit.title}` : null,
    themed: Boolean(input.theme?.trim()),
    studentVocabulary: studentLemmas.length > 0,
    words: coverage.words,
    aboveLevelCount: coverage.aboveLevel.length,
    offLadderCount: coverage.offLadder.length,
    unresolvedCount: coverage.unresolved.length,
    aboveLevel: coverage.aboveLevel
      .slice(0, LOG_LIST_LIMIT)
      .map((w) => `${w.word}=${w.lemma}@${w.unit}`)
      .join(", "),
    offLadder: coverage.offLadder
      .slice(0, LOG_LIST_LIMIT)
      .map((w) => `${w.word}=${w.lemmas.join("|")}`)
      .join(", "),
    unresolved: coverage.unresolved.slice(0, LOG_LIST_LIMIT).join(", "),
  };
}
