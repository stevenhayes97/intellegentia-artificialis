import { readFileSync } from "node:fs";
import { chicagoDayIndex, isExcludedLemma, rotationHash } from "./dictionary/daily.ts";
import { dictionaryDb } from "./dictionary/db.ts";
import { DEFAULT_LATIN_LETTERFORM, type LatinLetterform } from "./dictionary/latin.ts";
import { buildEntryCard, resolveLadderWord, type EntryCard } from "./flashcards.ts";
import { VOCABULARY_UNITS } from "./vocabulary-ladder.ts";

/** Five common words to learn each day, shown like the flashcards. */

export const DAILY_VOCABULARY_SIZE = 5;
/** Two years of days before a word returns. Much further down the ranking, the words stop being standard ones. */
export const DAILY_VOCABULARY_DAYS = 730;

type EntriesFile = { english: Record<string, string>; skip: Record<string, string> };

/** The few words whose card the dictionary cannot settle; the file says what each list is for. */
export const DAILY_VOCABULARY_DATA = JSON.parse(
  readFileSync(new URL("./daily-vocabulary-entries.json", import.meta.url), "utf8"),
) as EntriesFile;

/**
 * Entries with a reviewed definition, most prominent first. The dictionary has
 * no word frequencies, but Lewis & Short writes its longest articles for the commonest words.
 */
const entriesByArticleLength = dictionaryDb.prepare(`
  SELECT e.entry_key
  FROM entries e
  JOIN curated_definitions d ON d.entry_key = e.entry_key AND d.rank = 1
  ORDER BY (SELECT sum(length(s.sense_text)) FROM senses s WHERE s.entry_key = e.entry_key) DESC, e.entry_key
`);

/** Names of people, gods, and places are not vocabulary to learn; nor are crude words. */
function isTeachable(entryKey: string): boolean {
  return !/^\p{Lu}/u.test(entryKey) && !isExcludedLemma(entryKey) && !(entryKey in DAILY_VOCABULARY_DATA.skip);
}

function ladderKeys(): string[] {
  return VOCABULARY_UNITS.flatMap((unit) => unit.words).flatMap((word) => {
    const resolved = resolveLadderWord(word);
    return resolved.ok ? [resolved.key] : [];
  });
}

/** The graded vocabulary, then the most prominent other words, up to two years' worth. */
function commonWordKeys(): string[] {
  const ranked = (entriesByArticleLength.all() as Array<{ entry_key: string }>).map((row) => row.entry_key);
  const keys = new Set([...ladderKeys(), ...ranked].filter(isTeachable));
  return [...keys].slice(0, DAILY_VOCABULARY_DAYS * DAILY_VOCABULARY_SIZE);
}

let rotation: string[] | null = null;

/**
 * Entry keys in the order the days walk them: by a hash of the key, as the word of the day does, so
 * a day mixes topics and parts of speech and every server picks the same words.
 */
export function dailyVocabularyRotation(): readonly string[] {
  rotation ??= commonWordKeys()
    .map((key) => ({ key, hash: rotationHash(key) }))
    .sort((a, b) => a.hash - b.hash || (a.key < b.key ? -1 : 1))
    .map(({ key }) => key);
  return rotation;
}

/** The day's five words. Days follow the America/Chicago date, and no word returns until all have been shown. */
export function dailyVocabulary(instant: Date, letterform: LatinLetterform = DEFAULT_LATIN_LETTERFORM): EntryCard[] {
  const keys = dailyVocabularyRotation();
  const start = (chicagoDayIndex(instant) * DAILY_VOCABULARY_SIZE) % keys.length;
  return keys.slice(start, start + DAILY_VOCABULARY_SIZE).flatMap((key) => {
    const built = buildEntryCard(key, letterform);
    if (!built.ok) return [];
    return [{ ...built.card, english: DAILY_VOCABULARY_DATA.english[key] ?? built.card.english }];
  });
}
