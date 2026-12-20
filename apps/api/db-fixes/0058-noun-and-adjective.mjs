// Words used both as nouns and as adjectives (senex, iuvenis, triremis...).
//
// Lewis & Short files many words that Latin uses mostly as nouns under "adj.",
// with the noun as a sub-sense, and the converter kept only that label. The
// word page then called senex an adjective, glossed it "old man", and built a
// three-gender adjective table with forms that do not occur (senia, senium).
//
// 0058-noun-and-adjective.tsv is the one list. This script:
//   1. relabels its "primary noun" rows as nouns with the headword fields the
//      TSV gives (so the page shows a noun table: senex, senis, sene, senum);
//   2. fills the secondary_part_of_speech table from its "also" column, which
//      the word page shows as "also adjective" / "also noun" and the English
//      search filter matches;
//   3. reorders the curated glosses of iuvenis and medicus, whose first gloss
//      was the adjective, so the headline gloss matches the noun label.
// Then 0050 is re-run, so spelling-variant stubs (villicus, v. vilicus) follow
// their relabelled target, as 0020 re-runs 0004.
//
// Only rows that differ are touched, so a second run changes nothing.
//
// Usage (from the repo root):
//   node apps/api/db-fixes/0058-noun-and-adjective.mjs            # report only
//   node apps/api/db-fixes/0058-noun-and-adjective.mjs --apply    # write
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
const PARTS = new Set(["noun", "adjective"]);
const GENDERS = new Set(["M", "F", "N", "Comm"]);

const rows = [];
for (const line of readFileSync(resolve(here, "0058-noun-and-adjective.tsv"), "utf8").split("\n")) {
  if (!line.trim() || line.startsWith("#") || line.startsWith("entry_key\t")) continue;
  const [key, primary, also, orthography, genitive, gender, declension] = line.split("\t").map((s) => s?.trim() ?? "");
  if (!key || !PARTS.has(primary)) throw new Error(`bad line: ${line}`);
  if (also && (!PARTS.has(also) || also === primary)) throw new Error(`${key}: bad "also" ${also}`);
  if (primary === "noun") {
    if (!orthography || !genitive || !GENDERS.has(gender) || !/^[1-5]$/.test(declension)) {
      throw new Error(`${key}: a noun row needs orthography, genitive, gender and declension`);
    }
  } else if (orthography || genitive || gender || declension) {
    throw new Error(`${key}: an adjective row keeps the dictionary's fields; leave them empty`);
  }
  rows.push({ key, primary, also, orthography, genitive, gender, declension: Number(declension) || null });
}
if (new Set(rows.map((r) => r.key)).size !== rows.length) throw new Error("duplicate entry_key in the TSV");

/** Curated glosses rewritten so the noun leads; every other entry's glosses are left alone. */
const GLOSSES = {
  juvenis: [
    "young man, youth",
    "a young person of either sex, roughly between twenty and forty",
    "as an adjective, young",
  ],
  medicus1: ["doctor, physician", "as an adjective, healing, medical"],
};

const db = new DatabaseSync(databaseFile, { readOnly: !apply });

const hasTable = db
  .prepare(`SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'secondary_part_of_speech'`)
  .get();
const currentSecondary = new Map(
  hasTable
    ? db
        .prepare(`SELECT entry_key, part_of_speech FROM secondary_part_of_speech`)
        .all()
        .map((r) => [r.entry_key, r.part_of_speech])
    : [],
);
const entry = db.prepare(
  `SELECT part_of_speech, title_orthography, title_genitive, gender, declension FROM entries WHERE entry_key = ?`,
);
const definitions = db.prepare(`SELECT rank, definition FROM curated_definitions WHERE entry_key = ? ORDER BY rank`);
const examples = db.prepare(`SELECT COUNT(*) AS n FROM curated_definition_examples WHERE entry_key = ?`);

const relabels = [];
for (const row of rows) {
  const current = entry.get(row.key);
  if (!current) throw new Error(`${row.key}: no such entry`);
  if (row.primary !== "noun") continue;
  const same =
    current.part_of_speech === "noun" &&
    current.title_orthography === row.orthography &&
    current.title_genitive === row.genitive &&
    current.gender === row.gender &&
    current.declension === row.declension;
  if (!same) relabels.push({ row, from: current.part_of_speech });
}

const wanted = new Map(rows.filter((r) => r.also).map((r) => [r.key, r.also]));
const secondaryChanged =
  !hasTable ||
  wanted.size !== currentSecondary.size ||
  [...wanted].some(([key, part]) => currentSecondary.get(key) !== part);

const glossRewrites = [];
for (const [key, list] of Object.entries(GLOSSES)) {
  const current = definitions.all(key).map((r) => r.definition);
  if (JSON.stringify(current) === JSON.stringify(list)) continue;
  if (examples.get(key).n > 0) throw new Error(`${key}: has curated examples keyed by rank; reorder them too`);
  glossRewrites.push({ key, list });
}

for (const { row, from } of relabels) {
  console.log(
    `  ${row.key}: ${from} → noun | ${row.orthography}, ${row.genitive}, ${row.gender}, decl ${row.declension}`,
  );
}
if (secondaryChanged) console.log(`  secondary_part_of_speech: ${wanted.size} rows`);
for (const { key } of glossRewrites) console.log(`  ${key}: curated glosses reordered, noun first`);
console.log(
  `relabels: ${relabels.length}; secondary table ${secondaryChanged ? "to write" : "up to date"}; gloss rewrites: ${glossRewrites.length}`,
);

if (!apply) {
  console.log("dry run; pass --apply to write");
  process.exit(0);
}
if (!relabels.length && !secondaryChanged && !glossRewrites.length) {
  db.close();
  process.exit(0);
}

const setNoun = db.prepare(`
  UPDATE entries
  SET part_of_speech = 'noun', title_orthography = ?, title_genitive = ?, gender = ?, declension = ?
  WHERE entry_key = ?`);
const deleteDefinitions = db.prepare(`DELETE FROM curated_definitions WHERE entry_key = ?`);
const insertDefinition = db.prepare(`INSERT INTO curated_definitions (entry_key, rank, definition) VALUES (?, ?, ?)`);

db.exec("BEGIN");
for (const { row } of relabels) {
  setNoun.run(row.orthography, row.genitive, row.gender, row.declension, row.key);
}
if (secondaryChanged) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS secondary_part_of_speech (
      entry_key TEXT NOT NULL PRIMARY KEY REFERENCES entries (entry_key),
      part_of_speech TEXT NOT NULL CHECK (part_of_speech IN ('noun', 'adjective'))
    )`);
  db.exec(`DELETE FROM secondary_part_of_speech`);
  const insert = db.prepare(`INSERT INTO secondary_part_of_speech (entry_key, part_of_speech) VALUES (?, ?)`);
  for (const [key, part] of wanted) insert.run(key, part);
}
for (const { key, list } of glossRewrites) {
  deleteDefinitions.run(key);
  list.forEach((definition, index) => insertDefinition.run(key, index + 1, definition));
}
db.exec("COMMIT");
db.close();
console.log(`wrote ${databaseFile}`);

// A spelling-variant stub of a relabelled word (villicus, v. vilicus) takes the target's
// class in 0050; re-run it so one pass of run-all settles both.
if (relabels.length > 0) {
  const fix0050 = fileURLToPath(new URL("./0050-infer-part-of-speech.mjs", import.meta.url));
  const result = spawnSync(process.execPath, ["--no-warnings", fix0050, "--apply", "--db", databaseFile], {
    stdio: "inherit",
  });
  if (result.status !== 0) process.exit(result.status ?? 1);
}
