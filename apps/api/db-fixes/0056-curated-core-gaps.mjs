// Curated glosses for core words that had none (ac, nec, vos, cum, fio, Roma...).
//
// A check of the DCC Latin Core Vocabulary (about 1,000 most frequent words)
// against curated_definitions found 23 core words with no curated gloss (22 are glossed here), so search
// showed "-" for them and their word pages had no learner definition. Most are
// entries Lewis & Short print only as a pointer ("ac, v. atque", "vos, v. tu",
// "pauci, v. paucus") or as a participle inside its verb (aptus, sanctus); the
// conjunction cum (Cum2) had none at all. Roma, Italia and Sicilia, cuniculus,
// illac and the adverb salve are added for the same reason.
// 0056-curated-core-gaps.tsv glosses each one from the article it points to. An
// entry's rows are inserted only when it has no curated definition yet.
//
// Six of these entries had no part of speech, two of the adjectives no declension
// class and three nouns no gender; they are set below (and seu, a conjunction, is
// relabelled), so no curated entry is left without them (the audit counts each).
//
// fore (= futurum esse) is left out: it is an infinitive with no conjugation, so a
// verb label adds an audit problem and no label leaves a curated entry without one.
//
// A second run changes nothing.
//
// Usage (from the repo root):
//   node apps/api/db-fixes/0056-curated-core-gaps.mjs            # report only
//   node apps/api/db-fixes/0056-curated-core-gaps.mjs --apply    # write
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
for (const line of readFileSync(resolve(here, "0056-curated-core-gaps.tsv"), "utf8").split("\n")) {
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
  antequam: { part_of_speech: "conjunction" },
  ceterum: { part_of_speech: "adverb" },
  major: { part_of_speech: "adjective", declension: 3 },
  pauci: { part_of_speech: "adjective", declension: 1 },
  paulo: { part_of_speech: "adverb" },
  plerumque: { part_of_speech: "adverb" },
  seu: { part_of_speech: "conjunction" },
  superi: { part_of_speech: "noun", gender: "M" },
  volucris: { gender: "F" },
  Sicilia: { part_of_speech: "noun", gender: "F" },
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
