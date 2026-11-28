import { classifyPart, parseAdjectiveHeader } from "./paradigm.ts";

/**
 * Part of speech shown to learners. `WordClass` only separates the words that get
 * paradigm tables (noun, verb, adjective) from everything else; this names the rest.
 */
export type PartOfSpeech =
  | "noun"
  | "verb"
  | "adjective"
  | "participle"
  | "participial adjective"
  | "adverb"
  | "pronoun"
  | "preposition"
  | "conjunction"
  | "interjection"
  | "numeral"
  | "particle"
  | "prefix"
  | "suffix"
  | "phrase"
  | "letter";

const CANONICAL = new Set<string>([
  "noun",
  "verb",
  "adjective",
  "participle",
  "participial adjective",
  "adverb",
  "pronoun",
  "preposition",
  "conjunction",
  "interjection",
  "numeral",
  "particle",
  "prefix",
  "suffix",
  "phrase",
  "letter",
]);

// Lewis & Short abbreviations, as the converter left them at the start of the label.
const ABBREVIATIONS: Array<[RegExp, PartOfSpeech]> = [
  [/^v\.\s/i, "verb"],
  [/^p\.\s*a\./i, "participial adjective"],
  [/^part(?:iciple|\.)/i, "participle"],
  [/^adv/i, "adverb"],
  [/^adj/i, "adjective"],
  [/^subst/i, "noun"],
  [/^prep/i, "preposition"],
  [/^conj/i, "conjunction"],
  [/^interj/i, "interjection"],
  [/^pron/i, "pronoun"],
  [/^num/i, "numeral"],
];

/**
 * Canonical part of speech for an entry, or null when the dictionary gives none.
 *
 * The converter concatenated every label it found in the article (`adv.prep.`,
 * `v. a.P. a.adv.`), so the first label is taken as the headword's own (verbs
 * whose first label belonged to a derived word are relabelled by db-fixes/0017).
 * A substantive whose header gives adjective endings is an adjective.
 */
export function partOfSpeechLabel(row: {
  entry_key: string;
  part_of_speech: string | null;
  main_notes: string | null;
}): PartOfSpeech | null {
  const raw = row.part_of_speech?.trim() ?? "";
  if (!raw) return null;
  const lower = raw.toLowerCase();
  const className = classifyPart(raw);
  if (className !== "other") return className;

  if (CANONICAL.has(lower)) return lower as PartOfSpeech;

  for (const [pattern, label] of ABBREVIATIONS) {
    if (!pattern.test(raw)) continue;
    if (label === "noun" && parseAdjectiveHeader(row.main_notes, row.entry_key)) return "adjective";
    return label;
  }
  return null;
}

/**
 * Coarse groups learners can filter English search by. Participles count as verbs,
 * participial adjectives as adjectives; anything rarer (or unlabelled) is "other".
 */
export type PartOfSpeechFilter =
  | "noun"
  | "verb"
  | "adjective"
  | "adverb"
  | "pronoun"
  | "preposition"
  | "conjunction"
  | "interjection"
  | "numeral"
  | "other";

export const PART_OF_SPEECH_FILTERS: readonly PartOfSpeechFilter[] = [
  "noun",
  "verb",
  "adjective",
  "adverb",
  "pronoun",
  "preposition",
  "conjunction",
  "interjection",
  "numeral",
  "other",
];

const FILTER_SET = new Set<string>(PART_OF_SPEECH_FILTERS);

export function partOfSpeechFilterGroup(label: PartOfSpeech | null): PartOfSpeechFilter {
  if (label === "participle") return "verb";
  if (label === "participial adjective") return "adjective";
  if (label && FILTER_SET.has(label)) return label as PartOfSpeechFilter;
  return "other";
}

/**
 * Parses `pos=noun,verb` (or repeated `pos=`) into a filter set. Unknown values are
 * dropped; returns undefined when nothing valid is selected (no filtering).
 */
export function parsePartOfSpeechFilters(raw: unknown): Set<PartOfSpeechFilter> | undefined {
  const values = (Array.isArray(raw) ? raw : [raw])
    .filter((value): value is string => typeof value === "string")
    .flatMap((value) => value.split(","))
    .map((value) => value.trim().toLowerCase())
    .filter((value): value is PartOfSpeechFilter => FILTER_SET.has(value));
  return values.length > 0 ? new Set(values) : undefined;
}

/** True when no filter is set, or the match's part of speech is in one of the groups. */
export function matchesPartsOfSpeech(
  partOfSpeech: string | null,
  filters: ReadonlySet<PartOfSpeechFilter> | undefined,
): boolean {
  if (!filters || filters.size === 0) return true;
  return filters.has(partOfSpeechFilterGroup(partOfSpeech as PartOfSpeech | null));
}
