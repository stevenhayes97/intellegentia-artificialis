// Curated glosses for entries that share a spelling with a glossed word.
//
// Lewis & Short gives words with the same spelling separate entries (Phoenix1, Phoenix2,
// phoenix3). Where one had a curated definition and another had none, search listed both but
// showed "-" for the second, so it looked like a duplicate (fixes 0079 and 0081 did Aegyptus
// and Phoenix). About 580 entries were like that, leaving out cross-references, which search
// already labels. 0082-namesake-glosses.tsv defines 568 of them from their articles.
//
// Left without a gloss: AC1 (a root), ai2, occido3, compes2, fidus2, manus2, partus3 (bare notes on
// a form, with no paradigm to give), No2 (no gender given), propudium2 (a doubtful reading),
// merces2 (merces for merx: a paradigm of its own would come before merx when a student looks up
// mercis).
//
// A rare word is not given the bare English of a common one (meto1 is "same as metor (measure)",
// not "measure"): English search breaks ties by length, so it would come before the usual word.
//
// ENTRY_FIELDS fills the part of speech and noun fields that a curated entry needs, from the
// entry's own article or from the word it is a spelling of (moenia2 from munia, nitela2 from
// nitella, platea2 from platalea). Olympus3 had "1" for its genitive i, and Copia2 "ac" for
// ae. Creo's genitive is from Gaffiot (Creo, onis).
// Apis3 follows Pliny (5.39, in Libya Mareotis), not Lewis & Short, which says Lake Maeotis.
//
// An entry's rows are inserted only when it has no curated definition yet, and a field is set
// only when it differs, so a second run changes nothing.
//
// Usage (from the repo root):
//   node apps/api/db-fixes/0082-namesake-glosses.mjs            # report only
//   node apps/api/db-fixes/0082-namesake-glosses.mjs --apply    # write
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
for (const line of readFileSync(resolve(here, "0082-namesake-glosses.tsv"), "utf8").split("\n")) {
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
  absque2: { part_of_speech: "phrase" },
  an3: { part_of_speech: "particle" },
  Apis3: { part_of_speech: "phrase" },
  Arbor2: { part_of_speech: "phrase" },
  Argentarius2: { part_of_speech: "phrase" },
  Ater2: { part_of_speech: "phrase" },
  Felicitas2: { part_of_speech: "phrase" },
  conditio1: {
    part_of_speech: "noun",
    title_orthography: "condĭtĭo",
    title_genitive: "ōnis",
    gender: "F",
    declension: 3,
  },
  Dossennus2: {
    part_of_speech: "noun",
    title_orthography: "Dossennus",
    title_genitive: "i",
    gender: "M",
    declension: 2,
  },
  Faustus2: { part_of_speech: "noun", title_orthography: "Faustus", title_genitive: "i", gender: "M", declension: 2 },
  Felix2: { part_of_speech: "noun", title_orthography: "Fēlix", title_genitive: "īcis", gender: "M", declension: 3 },
  Fraus2: { part_of_speech: "noun", title_orthography: "Fraus", title_genitive: "Fraudis", gender: "F", declension: 3 },
  illuc1: { part_of_speech: "pronoun" },
  lucinus2: { part_of_speech: "noun", title_orthography: "lūcīnus", title_genitive: "i", gender: "M", declension: 2 },
  Lupus2: { part_of_speech: "noun", title_orthography: "Lŭpus", title_genitive: "i", gender: "M", declension: 2 },
  Marculus2: { part_of_speech: "noun", title_orthography: "Marcŭlus", title_genitive: "i", gender: "M", declension: 2 },
  mentum2: { part_of_speech: "noun", title_orthography: "mentum", title_genitive: "i", gender: "N", declension: 2 },
  moenia2: { part_of_speech: "noun", title_orthography: "moenĭa", title_genitive: "ium", gender: "N", declension: 3 },
  Muto3: { part_of_speech: "noun", title_orthography: "Mūto", title_genitive: "ōnis", gender: "M", declension: 3 },
  nec2: { part_of_speech: "prefix" },
  nitela2: { part_of_speech: "noun", title_orthography: "nītēla", title_genitive: "ae", gender: "F", declension: 1 },
  platea2: { part_of_speech: "noun", title_orthography: "plătĕa", title_genitive: "ae", gender: "F", declension: 1 },
  quandoque2: { part_of_speech: "conjunction" },
  quinque2: { part_of_speech: "phrase" },
  quis3: { part_of_speech: "pronoun" },
  quod2: { part_of_speech: "numeral" },
  quoque2: { part_of_speech: "phrase" },
  salve2: { part_of_speech: "interjection" },
  se2: { part_of_speech: "prefix" },
  sed3: { part_of_speech: "pronoun" },
  stagnum2: { part_of_speech: "noun", title_orthography: "stagnum", title_genitive: "i", gender: "N", declension: 2 },
  sum2: { part_of_speech: "pronoun" },
  utique1: { part_of_speech: "conjunction" },
  ve2: { part_of_speech: "prefix" },
  Carus2: { gender: "M" },
  lacertus2: { gender: "M" },
  Meto3: { gender: "M" },
  verum2: { gender: "N" },
  Claritas2: { title_genitive: "ātis", declension: 3 },
  Maria2: { title_genitive: "ae", declension: 1 },
  Typhon2: { part_of_speech: "noun", gender: "M" },
  Concordia2: { gender: "F" },
  Copia2: { title_genitive: "ae", declension: 1 },
  Io2: { declension: 3 },
  Olympus3: { title_genitive: "i", declension: 2 },
  Pulcher2: { declension: 2 },
  Creo2: { title_genitive: "ōnis", declension: 3 },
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
