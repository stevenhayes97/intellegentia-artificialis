// Remove editor's notes in parentheses from curated_definitions.
//
// Some definitions carry a parenthetical that talks about the gloss rather
// than giving its meaning: "(rare)", "(a transferred sense)", "(root sense)",
// "(a vivid idiom)", "(a common trop use)", "(obscure gloss)", "(species
// uncertain)". Most come from one curation batch (entries d-o). Learners see
// them on the word page, where they read as notes left by an editor.
//
// Each such parenthetical was reviewed and recorded in
// 0009-curated-editorial-notes.tsv (entry_key, rank, old, new):
//
//   new empty  the note says nothing a learner needs; it is removed, with the
//              space before it and any punctuation it leaves dangling.
//   new set    the note mixes commentary with real usage information, which
//              is kept: "(a common idiom, with the dative)" -> "(with the
//              dative)", "(rare, of a plough)" -> "(of a plough)".
//
// Parentheticals that carry meaning, construction, context, period or
// register ("(with the accusative)", "(of a word)", "(poetic)", "(term of
// abuse)", "(after Augustus)") are not listed and stay as they are.
//
// A row whose old text is gone and whose replacement is already there (or was
// a deletion) is reported as "already done", so a second run changes nothing.
// A row whose old text is missing for any other reason stops the run before
// anything is written.
//
// Usage (from the repo root):
//   node apps/api/db-fixes/0009-curated-editorial-notes.mjs                 # report only
//   node apps/api/db-fixes/0009-curated-editorial-notes.mjs --verbose       # list every change
//   node apps/api/db-fixes/0009-curated-editorial-notes.mjs --apply         # write to lewis_short.db
//   node apps/api/db-fixes/0009-curated-editorial-notes.mjs --apply --db /tmp/copy.db

import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const verbose = args.includes("--verbose");
const dbFlag = args.indexOf("--db");
if (dbFlag !== -1 && !args[dbFlag + 1]) fail("--db needs a path");
const databaseFile = dbFlag === -1 ? fileURLToPath(new URL("../lewis_short.db", import.meta.url)) : args[dbFlag + 1];
const tsvFile = fileURLToPath(new URL("./0009-curated-editorial-notes.tsv", import.meta.url));

function fail(message) {
  console.error(`error: ${message}`);
  process.exit(1);
}

const lines = readFileSync(tsvFile, "utf8")
  .split("\n")
  .filter((line) => line !== "");
if (lines.shift() !== "entry_key\trank\told\tnew") fail("TSV header must be entry_key<TAB>rank<TAB>old<TAB>new");
const rows = lines.map((line, i) => {
  const [key, rank, old, replacement, ...extra] = line.split("\t");
  const where = `TSV line ${i + 2} (${key} ${rank})`;
  if (extra.length || replacement === undefined) fail(`${where}: needs exactly 4 columns`);
  if (!/^\d+$/.test(rank)) fail(`${where}: rank must be a number`);
  if (!/^\(.*\)$/.test(old)) fail(`${where}: old must be a parenthetical`);
  if (replacement !== "" && !/^\(.*\)$/.test(replacement)) fail(`${where}: new must be empty or a parenthetical`);
  return { key, rank: Number(rank), old, replacement, where };
});

/** Remove or replace one parenthetical and tidy the punctuation around it. */
function edit(text, old, replacement) {
  if (replacement !== "") return text.replace(old, replacement);
  const at = text.indexOf(old);
  let out = text.slice(0, at).replace(/\s+$/, "") + text.slice(at + old.length);
  out = out
    .replace(/\s+([,;:.])/g, "$1")
    .replace(/([,;:])\1+/g, "$1")
    .replace(/,\s*([;:])/g, "$1")
    .replace(/\s{2,}/g, " ")
    .replace(/^[\s,;:]+/, "")
    .replace(/[\s,;:]+$/, "");
  return out;
}

const db = new DatabaseSync(databaseFile, { readOnly: !apply });
const read = db.prepare("SELECT definition FROM curated_definitions WHERE entry_key = ? AND rank = ?");
const write = db.prepare("UPDATE curated_definitions SET definition = ? WHERE entry_key = ? AND rank = ?");

const changes = [];
let done = 0;
for (const row of rows) {
  const current = read.get(row.key, row.rank);
  if (!current) fail(`${row.where}: no such curated definition`);
  const text = current.definition;
  if (!text.includes(row.old)) {
    if (row.replacement === "" || text.includes(row.replacement)) {
      done++;
      continue;
    }
    fail(`${row.where}: "${row.old}" not found in "${text}"`);
  }
  const next = edit(text, row.old, row.replacement);
  if (next.trim() === "") fail(`${row.where}: removing the note would leave an empty definition`);
  changes.push({ ...row, before: text, after: next });
}

if (verbose) for (const c of changes) console.log(`${c.key} ${c.rank}\n  - ${c.before}\n  + ${c.after}`);
console.log(
  `0009: ${changes.length} definition(s) to change (${changes.filter((c) => c.replacement === "").length} notes removed, ` +
    `${changes.filter((c) => c.replacement !== "").length} trimmed); ${done} already done.`,
);

if (apply && changes.length) {
  db.exec("BEGIN");
  try {
    for (const c of changes) write.run(c.after, c.key, c.rank);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  console.log(`0009: wrote ${changes.length} change(s) to ${databaseFile}.`);
} else if (!apply) {
  console.log("0009: dry run; pass --apply to write.");
}
db.close();
