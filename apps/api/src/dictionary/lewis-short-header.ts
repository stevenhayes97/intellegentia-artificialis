import { dictionaryDb } from "./db.ts";

let headers: ReadonlyMap<string, string> | null = null;

/**
 * An article's opening line as Lewis & Short prints it ("lautŭmĭae (lātŏmĭae), ārum, f., = λατομία,"):
 * forms, etymology and labels the import kept out of the senses. db-fixes/0064 restores it from the
 * Perseus edition for the entries where something would otherwise be missing from the page.
 * Empty when the table is missing (a database from before the fix).
 */
function load(): ReadonlyMap<string, string> {
  if (headers) return headers;
  const table = dictionaryDb
    .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'lewis_short_headers'")
    .get();
  const rows = table
    ? (dictionaryDb.prepare("SELECT entry_key, header FROM lewis_short_headers").all() as Array<{
        entry_key: string;
        header: string;
      }>)
    : [];
  headers = new Map(rows.map((row) => [row.entry_key, row.header]));
  return headers;
}

/** The entry's opening line, or null when the senses already hold the whole article. */
export function lewisShortHeader(key: string): string | null {
  return load().get(key) ?? null;
}
