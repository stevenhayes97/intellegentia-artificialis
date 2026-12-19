// Curated glosses for common adverbs that had none (fortiter, valde, aegre, certe...).
//
// Lewis & Short prints most adverbs only inside the article of the word they come
// from: the adverb's own entry says "fortiter, v. fortis" and holds a single "Fin."
// sense. 170 common adverbs (and a few particles such as forte, primum, tantum,
// vero) had no curated definition, so search showed "-" for them and their word
// pages were blank. 0043-curated-common-adverbs.tsv glosses them from the adverb's
// paragraph in the article each one points to. An entry's rows are inserted only
// when it has no curated definition yet.
//
// magnifice had no part of speech ("Advv., v. magnificus fin."); it is labelled
// adverb, like the others, so no curated entry is left without one.
//
// A second run changes nothing.
//
// Usage (from the repo root):
//   node apps/api/db-fixes/0043-curated-common-adverbs.mjs            # report only
//   node apps/api/db-fixes/0043-curated-common-adverbs.mjs --apply    # write
//   ... --db /tmp/copy.db

import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const dbArg = args.indexOf("--db");
const databaseFile =
  dbArg >= 0 ? resolve(args[dbArg + 1] ?? "") : fileURLToPath(new URL("../lewis_short.db", import.meta.url));
if (!existsSync(databaseFile)) {
  console.error(`database not found: ${databaseFile}`);
  process.exit(1);
}

const here = fileURLToPath(new URL(".", import.meta.url));

/** entry_key → [{ rank, definition }] in file order. */
const glosses = new Map();
for (const line of readFileSync(resolve(here, "0043-curated-common-adverbs.tsv"), "utf8").split("\n")) {
  if (!line.trim() || line.startsWith("#") || line.startsWith("entry_key\t")) continue;
  const [key, rank, definition] = line.split("\t").map((s) => s?.trim() ?? "");
  if (!key || !/^\d+$/.test(rank) || !definition) throw new Error(`bad line: ${line}`);
  const list = glosses.get(key) ?? [];
  list.push({ rank: Number(rank), definition });
  glosses.set(key, list);
}
for (const [key, list] of glosses) {
  list.forEach((row, index) => {
    if (row.rank !== index + 1) throw new Error(`${key}: ranks must run 1, 2, 3... without gaps`);
  });
}

/** Entry fields; a field left out is not touched. */
const ENTRY_FIELDS = {
  magnifice: { part_of_speech: "adverb" },
};

const db = new DatabaseSync(databaseFile);
const exists = db.prepare(`SELECT 1 FROM entries WHERE entry_key = ?`);
const curatedCount = db.prepare(`SELECT COUNT(*) AS n FROM curated_definitions WHERE entry_key = ?`);
const insert = db.prepare(`INSERT INTO curated_definitions (entry_key, rank, definition) VALUES (?, ?, ?)`);
const entryRow = db.prepare(
  `SELECT part_of_speech, title_orthography, title_genitive, declension, gender FROM entries WHERE entry_key = ?`,
);

const glossKeys = [];
for (const [key, list] of glosses) {
  if (!exists.get(key)) throw new Error(`no entry ${key}`);
  if (curatedCount.get(key).n > 0) continue;
  glossKeys.push(key);
  if (apply) for (const row of list) insert.run(key, row.rank, row.definition);
}

const fieldChanges = [];
for (const [key, fields] of Object.entries(ENTRY_FIELDS)) {
  const row = entryRow.get(key);
  if (!row) throw new Error(`no entry ${key}`);
  for (const [column, value] of Object.entries(fields)) {
    if (row[column] === value) continue;
    fieldChanges.push(`${key}.${column}: ${JSON.stringify(row[column])} -> ${JSON.stringify(value)}`);
    if (apply) db.prepare(`UPDATE entries SET ${column} = ? WHERE entry_key = ?`).run(value, key);
  }
}
db.close();

console.log(
  `${apply ? "added" : "would add"} curated definitions for ${glossKeys.length} entries${glossKeys.length ? `: ${glossKeys.join(", ")}` : ""}`,
);
console.log(`${apply ? "changed" : "would change"} ${fieldChanges.length} entry fields`);
for (const change of fieldChanges) console.log(`  ${change}`);
