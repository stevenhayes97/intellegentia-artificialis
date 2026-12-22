// Where each word comes from, for the word page's "Origin" section: the word_origins table.
//
// Two lists, one row per entry in each:
//
//   0063-word-origins-lewis-short.tsv  what Lewis & Short (1879) says, taken from the Perseus
//     TEI edition (PerseusDL/lexica, lat.ls.perseus-eng2.xml), which keeps marks the import lost:
//       borrowed    Lewis & Short's own dagger marks (type="greek", type="foreign"), or
//                   "= <Greek word>" where the Latin word is plainly that word in Latin letters
//       greek_name  a proper name printed with its Greek form
//       formed      an etymology that is only Latin words, all of them headwords here
//                   ("ob-caput"); "id." is replaced by the etymology it repeats
//       (empty)     anything else, kept as printed in `text`. A cognate ("kindr. with ῥόδον")
//                   must never be read as a loan, so nothing is inferred from these.
//     Greek whose accents the scan garbled past repair is left out (the language still shows).
//     Greek forms were compared with Gaffiot (2016 edition); where the scan had misread or lost
//     a word, Gaffiot's form stands.
//
//   0063-word-origins-reviewed.tsv     entries reviewed by hand against newer references, named
//     in `sources`. A reviewed row replaces the Lewis & Short one; what Lewis & Short said is
//     kept beside it when it differs, because the change of opinion is worth seeing.
//
// To add or correct an origin, edit the reviewed list and run `npm run db:fix`: the script
// compares the whole table with the two lists, so an edit reaches a database that already has it.
//
// `form` is a word in the source language, `meaning` what that word means, `via` and `via_form`
// the language that passed it on (Hebrew, via Greek). `roots` is "printed form>entry_key",
// joined by "|"; no key means several entries share the spelling. `certainty` is empty (certain),
// "probable" or "possible".
//
// Usage (from the repo root):
//   node apps/api/db-fixes/0063-word-origins.mjs            # report only
//   node apps/api/db-fixes/0063-word-origins.mjs --apply    # write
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

const RELATIONS = new Set(["borrowed", "greek_name", "formed", "inherited", "unknown"]);
const CERTAINTIES = new Set(["", "probable", "possible"]);
const COLUMNS = [
  "entry_key",
  "relation",
  "language",
  "form",
  "meaning",
  "certainty",
  "via",
  "via_form",
  "roots",
  "note",
  "sources",
  "lewis_short",
];

/** Rows of a TSV as objects keyed by its header line; "#" lines are comments. */
function readTsv(name) {
  const lines = readFileSync(new URL(name, import.meta.url), "utf8")
    .split("\n")
    .filter((line) => line.trim() && !line.startsWith("#"));
  const header = lines[0].split("\t");
  const rows = lines.slice(1).map((line) => {
    const cells = line.split("\t");
    if (cells.length !== header.length) throw new Error(`${name}: expected ${header.length} columns: ${line}`);
    return Object.fromEntries(header.map((column, index) => [column, cells[index].trim()]));
  });
  if (new Set(rows.map((row) => row.entry_key)).size !== rows.length) throw new Error(`${name}: duplicate entry_key`);
  return rows;
}

/** Lewis & Short's view in a few words, to print beside a reviewed origin. */
function lewisShortText(row) {
  const lead = row.relation === "formed" ? row.roots.replace(/>[^|]*/g, "").replaceAll("|", " + ") : "";
  const equals = row.form ? `= ${row.form}` : "";
  return [lead || equals, row.text].filter(Boolean).join("; ");
}

/** Does the reviewed row only confirm what Lewis & Short already said? */
const confirms = (reviewed, lewisShort) =>
  !lewisShort.text &&
  reviewed.relation === lewisShort.relation &&
  reviewed.language === lewisShort.language &&
  reviewed.form === lewisShort.form &&
  reviewed.roots.replace(/>[^|]*/g, "") === lewisShort.roots.replace(/>[^|]*/g, "");

const db = new DatabaseSync(databaseFile, { readOnly: !apply });
const keys = new Set(
  db
    .prepare("SELECT entry_key FROM entries")
    .all()
    .map((row) => row.entry_key),
);

const wanted = new Map();
for (const row of readTsv("./0063-word-origins-lewis-short.tsv")) {
  wanted.set(row.entry_key, { ...row, lewis_short: row.text });
}
for (const row of readTsv("./0063-word-origins-reviewed.tsv")) {
  if (!row.relation) throw new Error(`${row.entry_key}: a reviewed row needs a relation`);
  if (!row.sources) throw new Error(`${row.entry_key}: a reviewed row names its sources`);
  const before = wanted.get(row.entry_key);
  wanted.set(row.entry_key, {
    ...row,
    lewis_short: before && !confirms(row, before) ? lewisShortText(before) : "",
  });
}

const rows = [...wanted.values()]
  .sort((a, b) => (a.entry_key < b.entry_key ? -1 : 1))
  .map((row) => {
    const key = row.entry_key;
    if (!keys.has(key)) throw new Error(`${key}: no such entry`);
    if (row.relation && !RELATIONS.has(row.relation)) throw new Error(`${key}: bad relation ${row.relation}`);
    if (!CERTAINTIES.has(row.certainty)) throw new Error(`${key}: bad certainty ${row.certainty}`);
    if (row.relation === "borrowed" && !row.language) throw new Error(`${key}: a borrowed word needs a language`);
    if (row.relation === "formed" && !row.roots) throw new Error(`${key}: a formed word needs its roots`);
    if (row.via_form && !row.via) throw new Error(`${key}: via_form without via`);
    for (const root of row.roots ? row.roots.split("|") : []) {
      const [printed, target] = root.split(">");
      if (!printed || (target !== undefined && !keys.has(target))) throw new Error(`${key}: bad root ${root}`);
      if (target === key) throw new Error(`${key}: is its own root`);
    }
    return COLUMNS.map((column) => row[column] || null);
  });

const hasTable = db.prepare(`SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'word_origins'`).get();
const current = hasTable
  ? db
      .prepare(`SELECT ${COLUMNS.join(", ")} FROM word_origins`)
      .all()
      .map((row) => JSON.stringify(COLUMNS.map((column) => row[column])))
  : [];
const have = new Set(current);
const changed = rows.filter((row) => !have.has(JSON.stringify(row))).length;
const upToDate = hasTable && changed === 0 && current.length === rows.length;

console.log(
  `word_origins: ${rows.length} rows wanted, ${current.length} present, ${changed} new or different; ` +
    (upToDate ? "up to date" : "to write"),
);
if (!apply) {
  console.log("dry run; pass --apply to write");
  process.exit(0);
}
if (upToDate) process.exit(0);

db.exec("BEGIN");
db.exec("DROP TABLE IF EXISTS word_origins");
db.exec(`
  CREATE TABLE word_origins (
    entry_key TEXT NOT NULL PRIMARY KEY REFERENCES entries (entry_key),
    relation TEXT CHECK (relation IN ('borrowed', 'greek_name', 'formed', 'inherited', 'unknown')),
    language TEXT,
    form TEXT,
    meaning TEXT,
    certainty TEXT CHECK (certainty IN ('probable', 'possible')),
    via TEXT,
    via_form TEXT,
    roots TEXT,
    note TEXT,
    sources TEXT,
    lewis_short TEXT
  )`);
const insert = db.prepare(
  `INSERT INTO word_origins (${COLUMNS.join(", ")}) VALUES (${COLUMNS.map(() => "?").join(", ")})`,
);
for (const row of rows) insert.run(...row);
db.exec("COMMIT");
db.close();
console.log(`wrote ${databaseFile}`);
