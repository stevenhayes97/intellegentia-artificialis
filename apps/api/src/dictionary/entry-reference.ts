import { dictionaryDb } from "./db.ts";
import { formatLatin, type LatinLetterform } from "./latin.ts";

/**
 * Entries that are not words with a meaning of their own (db-fixes/0052 builds the table):
 * - `spurious`: a false reading, corrupt word or assumed form; not Latin, never linked
 * - `see`: the entry only points to another ("abjicio, v. abicio")
 * - `same_as`: the entry only equates itself with another ("aeviternus, = aeternus")
 * - `see_end`: the meaning is at the end of another article ("acerbe, v. acerbus" + "Fin.")
 */
export type EntryReferenceRelation = "spurious" | "see" | "same_as" | "see_end";

export type EntryReference = {
  relation: EntryReferenceRelation;
  /** The target as Lewis & Short prints it ("ācer"); null for spurious entries. */
  target: string | null;
  /** The target's entry key when one entry matches; null when ambiguous or missing (link a search instead). */
  targetKey: string | null;
  /** The section the pointer names ("II. E.", "P. a."), if any. */
  detail: string | null;
};

type ReferenceRow = {
  entry_key: string;
  relation: EntryReferenceRelation;
  target: string | null;
  target_key: string | null;
  detail: string | null;
};

let references: Map<string, ReferenceRow> | null = null;

function load(): Map<string, ReferenceRow> {
  if (references) return references;
  const hasTable = dictionaryDb
    .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'entry_references'")
    .get();
  const rows = hasTable
    ? (dictionaryDb
        .prepare("SELECT entry_key, relation, target, target_key, detail FROM entry_references")
        .all() as ReferenceRow[])
    : [];
  references = new Map(rows.map((row) => [row.entry_key, row]));
  return references;
}

/** What the entry points to instead of having a meaning of its own, or null for an ordinary entry. */
export function entryReference(key: string, letterform: LatinLetterform): EntryReference | null {
  const row = load().get(key);
  if (!row) return null;
  return {
    relation: row.relation,
    target: row.target == null ? null : formatLatin(row.target, letterform),
    targetKey: row.target_key,
    detail: row.detail,
  };
}
