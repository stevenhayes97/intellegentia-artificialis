import { dictionaryDb } from "./db.ts";
import { primaryGlossText, type RankedDefinition } from "./primary-glosses.ts";

type DefinitionRow = { entry_key: string; rank: number; definition: string };

const definitionsByKeys = (placeholders: string) =>
  dictionaryDb.prepare(`
  SELECT entry_key, rank, definition
  FROM curated_definitions
  WHERE entry_key IN (${placeholders})
  ORDER BY entry_key, rank
`);

/** Primary headline glosses for many entries in one query (search / suggest lists). */
export function primaryGlossesByKeys(keys: string[]): Map<string, string | null> {
  const unique = [...new Set(keys)];
  const result = new Map<string, string | null>();
  if (unique.length === 0) return result;

  const placeholders = unique.map(() => "?").join(", ");
  const rows = definitionsByKeys(placeholders).all(...unique) as DefinitionRow[];

  const grouped = new Map<string, RankedDefinition[]>();
  for (const row of rows) {
    const list = grouped.get(row.entry_key) ?? [];
    list.push({ rank: row.rank, definition: row.definition });
    grouped.set(row.entry_key, list);
  }

  for (const key of unique) {
    result.set(key, primaryGlossText(grouped.get(key) ?? []));
  }
  return result;
}

export function applyPrimaryGlosses<T extends { key: string; gloss: string | null }>(matches: T[]): T[] {
  const glosses = primaryGlossesByKeys(matches.map((match) => match.key));
  return matches.map((match) => ({
    ...match,
    gloss: glosses.get(match.key) ?? match.gloss,
  }));
}
