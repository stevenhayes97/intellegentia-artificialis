// Curated glosses for the proper names a learner meets most (Capitolium, Caesar,
// Ceres, Kalendae, Maria...).
//
// Only 29 proper names had a curated gloss (the gods and places of the vocabulary
// ladder, and Roma, Italia, Sicilia from fix 0056), so the Capitol, the Tiber,
// Caesar, Cicero, Hannibal, Vesta, the Calends and the Ides showed no learner
// definition. 0057-curated-proper-nouns.tsv glosses 45 of them in the shape the
// curated names already have: the English name alone at rank 1 (no comma, so it
// is the headline search shows), then one line from Lewis & Short on who or what
// it is. An entry's rows are inserted only when it has no curated definition yet.
//
// Tiberis was filed as an adjective with no headword fields, and Hannibal had no
// gender; they are set below, so the audit's curated-noun check stays at zero.
//
// A second run changes nothing.
//
// Usage (from the repo root):
//   node apps/api/db-fixes/0057-curated-proper-nouns.mjs            # report only
//   node apps/api/db-fixes/0057-curated-proper-nouns.mjs --apply    # write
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
for (const line of readFileSync(resolve(here, "0057-curated-proper-nouns.tsv"), "utf8").split("\n")) {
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
  Tiberis: { part_of_speech: "noun", title_orthography: "Tĭbĕris", title_genitive: "is", gender: "M", declension: 3 },
  Hannibal: { gender: "M" },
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
