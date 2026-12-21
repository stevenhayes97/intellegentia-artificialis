/**
 * In-memory index of `entries.entry_key`, so lookups that SQLite answers with a full table scan
 * (`lower(entry_key) = ...`, `GLOB ... || '[0-9]*'`, `COLLATE NOCASE`) become map lookups.
 * Mirrors `apps/api-rs/src/dictionary/key_index.rs`.
 *
 * Results match the SQL exactly: SQLite's `lower()` and NOCASE fold ASCII letters only, and rows
 * come back in the order the scan would return them (rowid order for the table scan).
 */
import { dictionaryDb } from "./db.ts";

/** SQLite's built-in `lower()` (without ICU): ASCII letters only. */
export function sqliteLower(value: string): string {
  return value.replace(/[A-Z]+/g, (letters) => letters.toLowerCase());
}

/**
 * `lower(entry_key)` and every prefix of it that ends right before an ASCII digit, mapped to
 * rowids in ascending order, so `lower(key) = v OR lower(key) GLOB v || '[0-9]*'` is one lookup.
 */
export function buildKeyIndex(keys: Iterable<{ rowid: number; key: string }>): Map<string, number[]> {
  const candidates = new Map<string, number[]>();
  const push = (text: string, rowid: number) => {
    const list = candidates.get(text);
    if (list) list.push(rowid);
    else candidates.set(text, [rowid]);
  };
  for (const { rowid, key } of keys) {
    const lowered = sqliteLower(key);
    for (let at = 0; at < lowered.length; at += 1) {
      const code = lowered.charCodeAt(at);
      if (code >= 48 && code <= 57) push(lowered.slice(0, at), rowid);
    }
    push(lowered, rowid);
  }
  return candidates;
}

/** Rowids for `variant`, or `null` when it holds a GLOB metacharacter and the caller must ask SQLite. */
export function lookupKeyIndex(index: Map<string, number[]>, variant: string): readonly number[] | null {
  if (/[*?[\]]/.test(variant)) return null;
  return index.get(sqliteLower(variant)) ?? [];
}

let index: Map<string, number[]> | undefined;

/**
 * Rowids where `lower(entry_key) = lower(variant) OR lower(entry_key) GLOB lower(variant) || '[0-9]*'`,
 * in rowid order, or `null` when `variant` holds a GLOB metacharacter.
 */
export function candidateRowids(variant: string): readonly number[] | null {
  index ??= buildKeyIndex(
    dictionaryDb.prepare("SELECT rowid, entry_key AS key FROM entries ORDER BY rowid").all() as {
      rowid: number;
      key: string;
    }[],
  );
  return lookupKeyIndex(index, variant);
}
