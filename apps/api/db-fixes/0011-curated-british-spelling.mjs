// British spelling in curated definitions and English sentences.
//
// The curated English is overwhelmingly British (honour, harbour, colour,
// neighbour: ~585 uses), with a few dozen American spellings mixed in
// (labor, honor, rumor, favor, behavior, realization, judgment, toward).
// This standardises them on British forms.
//
// Many of these words are also Latin nouns (honor, color, labor, clamor,
// ardor, candor, dolor, rigor), and definitions quote Latin phrases such as
// "labor improbus" or "solis ardor". So nothing is replaced blindly: every
// occurrence was reviewed and the English ones are listed, row by row, in
// 0011-curated-british-spelling.tsv (table, entry_key, rank, old, new). Rows
// whose only match is Latin are not listed. Within a listed row every
// whole-word, case-sensitive match of old becomes new. `rank` is 0 for
// curated_sentences (the english column).
//
// A row whose old word is gone and whose new word is present is "already
// done", so a second run changes nothing; any other mismatch stops the run
// before anything is written. Since db-fix 0055 moved Latin usage examples out
// of curated definitions, a definition's word may now sit in one of its
// examples (curated_definition_examples); finding the new word there counts as
// done too.
//
// Usage (from the repo root):
//   node apps/api/db-fixes/0011-curated-british-spelling.mjs                 # report only
//   node apps/api/db-fixes/0011-curated-british-spelling.mjs --verbose       # list every change
//   node apps/api/db-fixes/0011-curated-british-spelling.mjs --apply         # write to lewis_short.db
//   node apps/api/db-fixes/0011-curated-british-spelling.mjs --apply --db /tmp/copy.db

import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const verbose = args.includes("--verbose");
const dbFlag = args.indexOf("--db");
if (dbFlag !== -1 && !args[dbFlag + 1]) fail("--db needs a path");
const databaseFile = dbFlag === -1 ? fileURLToPath(new URL("../lewis_short.db", import.meta.url)) : args[dbFlag + 1];
const tsvFile = fileURLToPath(new URL("./0011-curated-british-spelling.tsv", import.meta.url));

function fail(message) {
  console.error(`error: ${message}`);
  process.exit(1);
}

const lines = readFileSync(tsvFile, "utf8")
  .split("\n")
  .filter((line) => line !== "");
if (lines.shift() !== "table\tentry_key\trank\told\tnew")
  fail("TSV header must be table<TAB>entry_key<TAB>rank<TAB>old<TAB>new");

const db = new DatabaseSync(databaseFile, { readOnly: !apply });
const sql = {
  definitions: {
    read: db.prepare("SELECT definition AS text FROM curated_definitions WHERE entry_key = ? AND rank = ?"),
    write: db.prepare("UPDATE curated_definitions SET definition = ? WHERE entry_key = ? AND rank = ?"),
  },
  sentences: {
    read: db.prepare("SELECT english AS text FROM curated_sentences WHERE entry_key = ? AND ? = 0"),
    write: db.prepare("UPDATE curated_sentences SET english = ? WHERE entry_key = ? AND ? = 0"),
  },
};

const hasExamples = db
  .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'curated_definition_examples'")
  .get();
const exampleText = hasExamples
  ? db.prepare(
      "SELECT group_concat(coalesce(english, ''), ' ') AS text FROM curated_definition_examples WHERE entry_key = ? AND rank = ?",
    )
  : null;

// Several TSV rows can touch the same row (two words); apply them in sequence.
const pending = new Map();
let done = 0;
for (const [i, line] of lines.entries()) {
  const [table, key, rankText, old, replacement, ...extra] = line.split("\t");
  const where = `TSV line ${i + 2} (${table} ${key} ${rankText})`;
  if (extra.length || !replacement) fail(`${where}: needs exactly 5 columns`);
  if (!sql[table]) fail(`${where}: table must be definitions or sentences`);
  if (!/^[A-Za-z]+$/.test(old) || !/^[A-Za-z]+$/.test(replacement)) fail(`${where}: old/new must be single words`);
  const rank = Number(rankText);
  const id = `${table}\t${key}\t${rank}`;
  const current = pending.get(id)?.after ?? sql[table].read.get(key, rank)?.text;
  if (current === undefined) fail(`${where}: no such row`);
  const word = new RegExp(`\\b${old}\\b`, "g");
  if (!word.test(current)) {
    const moved = table === "definitions" ? (exampleText?.get(key, rank)?.text ?? "") : "";
    if (new RegExp(`\\b${replacement}\\b`).test(current) || new RegExp(`\\b${replacement}\\b`).test(moved)) {
      done++;
      continue;
    }
    fail(`${where}: "${old}" not found in "${current}"`);
  }
  const entry = pending.get(id) ?? { table, key, rank, before: current };
  entry.after = current.replace(word, replacement);
  pending.set(id, entry);
}

const changes = [...pending.values()];
if (verbose) for (const c of changes) console.log(`${c.table} ${c.key} ${c.rank}\n  - ${c.before}\n  + ${c.after}`);
console.log(`0011: ${changes.length} row(s) to change; ${done} TSV row(s) already done.`);

if (apply && changes.length) {
  db.exec("BEGIN");
  try {
    for (const c of changes) sql[c.table].write.run(c.after, c.key, c.rank);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  console.log(`0011: wrote ${changes.length} change(s) to ${databaseFile}.`);
} else if (!apply) {
  console.log("0011: dry run; pass --apply to write.");
}
db.close();
