/**
 * The word page's "Set phrases" section: phrases such as et ... et that puzzle a reader who
 * translates them word by word. set-phrases.json holds them once each, with the entry keys of the
 * words whose pages show them. The word page loads this module on demand to keep its own code small.
 */
import phrases from "./set-phrases.json" with { type: "json" };

export type SetPhrase = {
  latin: string;
  /** Dictionary entry keys of the words whose pages show the phrase. */
  words: string[];
  /** The word-for-word English that puzzles readers. */
  literal: string;
  /** What the phrase really means. */
  english: string;
  /** A sentence and its translation, with the words of the phrase between asterisks. */
  example: { latin: string; english: string };
  note?: string;
};

/** The phrases a word's page shows, in the order of the list. */
export function setPhrasesFor(entryKey: string): SetPhrase[] {
  return (phrases as SetPhrase[]).filter((phrase) => phrase.words.includes(entryKey));
}
