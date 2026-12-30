/**
 * Set phrases such as et ... et, which puzzle a reader who translates them word by word. A word page
 * shows the phrases its word belongs to, and the Grammar page lists them all by group.
 * set-phrases.json holds each phrase once, with its group and the entry keys of the words whose pages
 * show it. The word page loads this module on demand to keep its own code small.
 */
import phrases from "./set-phrases.json" with { type: "json" };

export type SetPhraseGroupId = "pairs" | "comparisons" | "small-words" | "expressions";

export type SetPhrase = {
  /** The phrase, with macrons. */
  latin: string;
  /** Where the Grammar page lists it. */
  group: SetPhraseGroupId;
  /** Each word of `latin` as written there, with its dictionary entry key. Their pages show the phrase. */
  words: Record<string, string>;
  /** Entry keys of further words whose pages show the phrase, such as a variant named in the note. */
  alsoOn?: string[];
  /** The word-for-word English that puzzles readers. */
  literal: string;
  /** What the phrase really means. */
  english: string;
  /** A sentence and its translation, with the words of the phrase between asterisks. */
  example: { latin: string; english: string };
  note?: string;
};

export type SetPhraseGroup = { id: SetPhraseGroupId; title: string; phrases: SetPhrase[] };

// Each phrase names its own words, which TypeScript would read as one type with every word optional.
const SET_PHRASES = phrases as unknown as SetPhrase[];

const GROUP_TITLES: readonly { id: SetPhraseGroupId; title: string }[] = [
  { id: "pairs", title: "Pairs" },
  { id: "comparisons", title: "Comparisons" },
  { id: "small-words", title: "Small words" },
  { id: "expressions", title: "Expressions" },
];

/** Every phrase, grouped for the Grammar page. */
export const SET_PHRASE_GROUPS: readonly SetPhraseGroup[] = GROUP_TITLES.map((group) => ({
  ...group,
  phrases: SET_PHRASES.filter((phrase) => phrase.group === group.id),
}));

/** The phrases a word's page shows, in the order of the list. */
export function setPhrasesFor(entryKey: string): SetPhrase[] {
  return SET_PHRASES.filter(
    (phrase) => Object.values(phrase.words).includes(entryKey) || phrase.alsoOn?.includes(entryKey),
  );
}
