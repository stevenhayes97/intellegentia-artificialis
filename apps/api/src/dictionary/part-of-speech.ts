import { classifyPart, parseAdjectiveHeader, parseVerbHeader } from "./paradigm.ts";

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
 * `v. a.P. a.adv.`, `P. a.P. a.` on *aio*), so the first label is usually, not
 * always, the headword's own. A verb header in `main_notes` (lemma, principal
 * parts, conjugation digit) wins over the label, and a substantive whose header
 * gives adjective endings is an adjective.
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

  if (parseVerbHeader(row.main_notes, row.entry_key)) return "verb";
  if (CANONICAL.has(lower)) return lower as PartOfSpeech;

  for (const [pattern, label] of ABBREVIATIONS) {
    if (!pattern.test(raw)) continue;
    if (label === "noun" && parseAdjectiveHeader(row.main_notes, row.entry_key)) return "adjective";
    return label;
  }
  return null;
}
