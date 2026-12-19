// Curated glosses for words a dictionary scan found without one.
//
// A scan of the uncurated entries (0047, 0048 fixed what else it found) turned up
// two kinds of gap:
//   - words the app's own curated example sentences use, so a learner clicks them
//     and lands on a page with no learner gloss: noctu, patria, rectus, subitus,
//     responsum, mandatum, hiberna, regia, rostra, me, tibi, mecum, quotidie ...;
//   - common words in the long tail of uncurated entries: numerals (sedecim,
//     septuaginta), carrus, diadema, salix, camelus, quotienscumque, and Vulgate
//     words (gehenna, calvaria, paracletus, lavacrum, peccatrix, revelatio).
// 0049-curated-scan-glosses.tsv glosses them. Many are Lewis & Short pointer entries
// ("noctu, v. nox"), glossed from the paragraph of the article they point to, in
// agreement with the glosses already curated there (as 0043 did for adverbs).
// Church senses cite the Clementine Vulgate. An entry's rows are inserted only
// when it has no curated definition yet.
//
// Left out on purpose: proper nouns (Roma, Italia ...), which are mostly left
// uncurated; gummi (indeclinable, compound gender) and pascua (stored as a
// feminine, but L&S's word is the neuter plural of pascuum), whose noun fields
// would need a decision first; cujusmodi, an indeclinable like ejusmodi, which
// would join the adjectives the audit counts as having no declension.
//
// Entry fields: pointer entries with no part of speech get one, so no curated
// entry is left without it; curated nouns get the gender their header gives, and
// basilica (a pointer to basilicus) gets a noun header, so no curated noun is left
// without gender, genitive and declension. A field is set only while it is empty.
//
// A second run changes nothing.
//
// Usage (from the repo root):
//   node apps/api/db-fixes/0049-curated-scan-glosses.mjs            # report only
//   node apps/api/db-fixes/0049-curated-scan-glosses.mjs --apply    # write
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
for (const line of readFileSync(resolve(here, "0049-curated-scan-glosses.tsv"), "utf8").split("\n")) {
  if (!line.trim() || line.startsWith("#") || line.startsWith("entry_key\t")) continue;
  const [key, rank, definition] = line.split("\t").map((s) => s?.trim() ?? "");
  if (!key || !/^\d+$/.test(rank) || !definition) throw new Error(`bad line: ${line}`);
  if (definition.includes("—")) throw new Error(`${key}: em dash in a definition`);
  const list = glosses.get(key) ?? [];
  list.push({ rank: Number(rank), definition });
  glosses.set(key, list);
}
for (const [key, list] of glosses) {
  list.forEach((row, index) => {
    if (row.rank !== index + 1) throw new Error(`${key}: ranks must run 1, 2, 3... without gaps`);
  });
}

/** Entry fields, each set only while it is NULL. */
const ENTRY_FIELDS = {
  noctu: { part_of_speech: "adverb" },
  quotidie: { part_of_speech: "adverb" },
  plus: { part_of_speech: "adverb" },
  me: { part_of_speech: "pronoun" },
  tibi: { part_of_speech: "pronoun" },
  mecum: { part_of_speech: "pronoun" },
  basilica: { part_of_speech: "noun", title_orthography: "băsĭlĭca", title_genitive: "ae", declension: 1, gender: "F" },
  patria: { gender: "F" },
  medicina: { gender: "F" },
  satira: { gender: "F" },
  venefica: { gender: "F" },
  regia: { gender: "F" },
  stragulum: { gender: "N" },
  rostra: { gender: "N" },
  responsum: { gender: "N" },
};

const db = new DatabaseSync(databaseFile);
const exists = db.prepare(`SELECT 1 FROM entries WHERE entry_key = ?`);
const curatedCount = db.prepare(`SELECT COUNT(*) AS n FROM curated_definitions WHERE entry_key = ?`);
const insert = db.prepare(`INSERT INTO curated_definitions (entry_key, rank, definition) VALUES (?, ?, ?)`);
const entryRow = db.prepare(
  `SELECT part_of_speech, title_orthography, title_genitive, declension, gender FROM entries WHERE entry_key = ?`,
);

const glossKeys = [];
const fieldChanges = [];
db.exec("BEGIN");
try {
  for (const [key, list] of glosses) {
    if (!exists.get(key)) throw new Error(`no entry ${key}`);
    if (curatedCount.get(key).n > 0) continue;
    glossKeys.push(key);
    for (const row of list) insert.run(key, row.rank, row.definition);
  }
  for (const [key, fields] of Object.entries(ENTRY_FIELDS)) {
    const row = entryRow.get(key);
    if (!row) throw new Error(`no entry ${key}`);
    for (const [column, value] of Object.entries(fields)) {
      if (row[column] !== null) continue;
      fieldChanges.push(`${key}.${column}: null -> ${JSON.stringify(value)}`);
      db.prepare(`UPDATE entries SET ${column} = ? WHERE entry_key = ?`).run(value, key);
    }
  }
  db.exec(apply ? "COMMIT" : "ROLLBACK");
} catch (error) {
  db.exec("ROLLBACK");
  throw error;
}
db.close();

const verb = apply ? "" : "would ";
console.log(
  `${verb}add curated definitions for ${glossKeys.length} entries${glossKeys.length ? `: ${glossKeys.join(", ")}` : ""}`,
);
console.log(`${verb}set ${fieldChanges.length} entry fields`);
for (const change of fieldChanges) console.log(`  ${change}`);
