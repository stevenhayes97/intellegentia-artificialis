// Give a curated example sentence to every curated noun and verb that had none.
//
// 227 nouns and verbs had curated definitions but no row in curated_sentences
// and no curated_skips reason, among them core textbook words (puer, pater,
// rex, mensa, nox, bellum, res, pars, locus, dominus, magister, affero). The
// new sentences are in 0012-curated-sentences-nouns-verbs.tsv
// (entry_key, latin, english) and follow the house style of the existing
// rows: capitalised, no final punctuation, no macrons, consonantal i written
// i (not j), British English, short textbook vocabulary, verbs in the first
// person where the verb allows it and impersonal verbs in the third person.
//
// A sentence is inserted only where the entry has no sentence. An entry whose
// sentence already matches the TSV is "already done"; one that has a
// different sentence (curated later by hand) is left alone and reported. A
// TSV key that is not a curated entry stops the run before anything is
// written.
//
// Usage (from the repo root):
//   node apps/api/db-fixes/0012-curated-sentences-nouns-verbs.mjs                 # report only
//   node apps/api/db-fixes/0012-curated-sentences-nouns-verbs.mjs --verbose       # list every sentence
//   node apps/api/db-fixes/0012-curated-sentences-nouns-verbs.mjs --apply         # write to lewis_short.db
//   node apps/api/db-fixes/0012-curated-sentences-nouns-verbs.mjs --apply --db /tmp/copy.db

import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const verbose = args.includes("--verbose");
const dbFlag = args.indexOf("--db");
if (dbFlag !== -1 && !args[dbFlag + 1]) fail("--db needs a path");
const databaseFile = dbFlag === -1 ? fileURLToPath(new URL("../lewis_short.db", import.meta.url)) : args[dbFlag + 1];
const tsvFile = fileURLToPath(new URL("./0012-curated-sentences-nouns-verbs.tsv", import.meta.url));

function fail(message) {
  console.error(`error: ${message}`);
  process.exit(1);
}

const lines = readFileSync(tsvFile, "utf8")
  .split("\n")
  .filter((line) => line !== "");
if (lines.shift() !== "entry_key\tlatin\tenglish") fail("TSV header must be entry_key<TAB>latin<TAB>english");
const seen = new Set();
const rows = lines.map((line, i) => {
  const [key, latin, english, ...extra] = line.split("\t");
  const where = `TSV line ${i + 2} (${key})`;
  if (extra.length || !english) fail(`${where}: needs exactly 3 columns`);
  if (seen.has(key)) fail(`${where}: duplicate entry_key`);
  seen.add(key);
  if (/[jJ]/.test(latin)) fail(`${where}: write consonantal i as i, not j`);
  if (/[āēīōūăĕĭŏŭȳ]/.test(latin)) fail(`${where}: no macrons or breves in Latin`);
  if (/[.!?;:]$/.test(latin) || /[.!?;:]$/.test(english)) fail(`${where}: no final punctuation`);
  if (!/^[A-Z]/.test(latin) || !/^[A-Z]/.test(english)) fail(`${where}: sentences start with a capital`);
  return { key, latin, english, where };
});

const db = new DatabaseSync(databaseFile, { readOnly: !apply });
const isCurated = db.prepare("SELECT 1 FROM curated_definitions WHERE entry_key = ? LIMIT 1");
const existing = db.prepare("SELECT latin, english FROM curated_sentences WHERE entry_key = ?");
const insert = db.prepare(
  "INSERT INTO curated_sentences (entry_key, latin, english, third_note) VALUES (?, ?, ?, NULL)",
);

const toInsert = [];
const kept = [];
let done = 0;
for (const row of rows) {
  if (!isCurated.get(row.key)) fail(`${row.where}: not a curated entry`);
  const current = existing.get(row.key);
  if (!current) toInsert.push(row);
  else if (current.latin === row.latin && current.english === row.english) done++;
  else kept.push({ ...row, current });
}

if (verbose) for (const r of toInsert) console.log(`${r.key}: ${r.latin} = ${r.english}`);
for (const k of kept) console.log(`kept existing sentence for ${k.key}: ${k.current.latin} = ${k.current.english}`);
console.log(
  `0012: ${toInsert.length} sentence(s) to add; ${done} already done; ${kept.length} entry(ies) already have another sentence.`,
);

if (apply && toInsert.length) {
  db.exec("BEGIN");
  try {
    for (const r of toInsert) insert.run(r.key, r.latin, r.english);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  console.log(`0012: wrote ${toInsert.length} sentence(s) to ${databaseFile}.`);
} else if (!apply) {
  console.log("0012: dry run; pass --apply to write.");
}
db.close();
