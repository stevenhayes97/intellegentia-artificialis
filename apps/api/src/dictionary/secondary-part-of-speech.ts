import { dictionaryDb } from "./db.ts";

/** The other part of speech of a word Latin uses both ways (senex: noun, also adjective). */
export type SecondaryPartOfSpeech = "noun" | "adjective";

/**
 * Filled by db-fixes/0058-noun-and-adjective from its TSV, the one list of these words.
 * Empty when the table is missing (a database from before the fix).
 */
const secondaryByKey: ReadonlyMap<string, SecondaryPartOfSpeech> = (() => {
  const table = dictionaryDb
    .prepare(`SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'secondary_part_of_speech'`)
    .get();
  if (!table) return new Map();
  const rows = dictionaryDb.prepare(`SELECT entry_key, part_of_speech FROM secondary_part_of_speech`).all() as Array<{
    entry_key: string;
    part_of_speech: SecondaryPartOfSpeech;
  }>;
  return new Map(rows.map((row) => [row.entry_key, row.part_of_speech]));
})();

/** "adjective" for senex (a noun also used as an adjective), "noun" for vicinus; null for most words. */
export function secondaryPartOfSpeech(entryKey: string): SecondaryPartOfSpeech | null {
  return secondaryByKey.get(entryKey) ?? null;
}
