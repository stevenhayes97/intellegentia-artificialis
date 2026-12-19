// Curated glosses for vocabulary-ladder words that had none, and for malum1 / malus2.
//
// 1. Glosses (0042-curated-ladder-glosses.tsv). 62 words of the graded vocabulary
//    ladder (male, celeriter, castra, legatus, iam's neighbours...) had no row in
//    curated_definitions, so search showed "-" for them and their word pages were
//    blank: most are Lewis & Short cross-references ("v. 1. lego", "Fin.") whose
//    meaning is printed in another article. Flashcards hid the gap with their own
//    glosses in apps/api/src/flashcard-entries.json. mălum (evil, "v. 1. malus")
//    and mālus (apple tree) are added too: a search for malum listed both with "-".
//    An entry's rows are inserted only when it has no curated definition yet.
//
// 2. Noun fields. Twelve of those nouns had no gender, Juppiter no genitive, and
//    Hercules was labelled "adj.adj.adj.adj." with no headword fields, so the new
//    curated nouns would have no or a wrong table. The values are read from each
//    Lewis & Short header (main_notes, or the article the cross-reference names).
//    Only rows whose stored value is still empty or wrong are touched.
//
// Then 0014 (pronunciations) is re-run for Hercules, which gains a headword.
// A second run changes nothing.
//
// Usage (from the repo root):
//   node apps/api/db-fixes/0042-curated-ladder-glosses.mjs            # report only
//   node apps/api/db-fixes/0042-curated-ladder-glosses.mjs --apply    # write
//   ... --db /tmp/copy.db

import { spawnSync } from "node:child_process";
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
for (const line of readFileSync(resolve(here, "0042-curated-ladder-glosses.tsv"), "utf8").split("\n")) {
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

/** Noun header fields; a field left out is not touched. */
const NOUN_FIELDS = {
  malum1: { gender: "N" },
  maritus2: { gender: "M" },
  liberi: { gender: "M" },
  inferi: { gender: "M" },
  legatus: { gender: "M" },
  Graecus2: { gender: "M" },
  castra: { gender: "N" },
  comitia: { gender: "N" },
  Gallia: { gender: "F" },
  Graecia: { gender: "F" },
  Troia: { gender: "F" },
  saga1: { gender: "F" },
  vinea: { gender: "F" },
  // Irregular table (irregular-nouns.ts); the genitive is stored for the header.
  Juppiter: { title_genitive: "Jŏvis" },
  // "Hercŭles, is and i ..., m." was filed as "adj.adj.adj.adj." with no fields.
  Hercules: { part_of_speech: "noun", title_orthography: "Hercŭles", title_genitive: "is", declension: 3, gender: "M" },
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
for (const [key, fields] of Object.entries(NOUN_FIELDS)) {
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
console.log(`${apply ? "changed" : "would change"} ${fieldChanges.length} noun fields`);
for (const change of fieldChanges) console.log(`  ${change}`);

if (apply && fieldChanges.length > 0) {
  const result = spawnSync(
    process.execPath,
    ["--no-warnings", resolve(here, "0014-pronunciations.mjs"), "--apply", "--db", databaseFile],
    {
      stdio: "inherit",
    },
  );
  if (result.status !== 0) process.exit(result.status ?? 1);
}
