// Curated content corrected after a reading of every word page (December 2026).
//
// Every page with curated definitions was read against its Lewis & Short article (and
// Gaffiot where the article was unclear). 0065-curated-full-scan.json holds what changed:
//
//   definitions   for each entry, its whole list of definitions with their examples, before
//                 and after. Typical faults: a noun gloss on an adjective ("fly" for
//                 muscarius), an English cognate with another meaning ("pacifier" for
//                 pacator, "publican" for publicanus), a sense of a different word, a
//                 quotation filed as a definition, an example whose translation did not
//                 match its Latin. "later" is the list after a newer fix corrected it again
//                 (0083: captivus; 0084: clavus, citharoedus; 0087: crimen); it is left alone too.
//   sentences     [key, before, after, later]: example sentences whose construction or meaning a
//                 Roman would not have used ("Graece docet" for "teaches Greek"). null removes
//                 the sentence; `skips` says why that word has none. The optional "later" is as above
//                 (0088: tractatus).
//   entries       [key, { column: [before, after] }]: a wrong part of speech (vereor was an
//                 adverb), gender (solum was masculine) or genitive.
//   verb_headers  [key, principal parts]: for verbs whose header in the import is missing or
//                 garbled (see 0037).
//
// A row is changed only while it still reads as "before"; one that already reads as "after"
// is left alone, so a second run changes nothing. Anything else means the content was edited
// since, and the fix stops so the row can be checked.
//
// Usage (from the repo root):
//   node apps/api/db-fixes/0065-curated-full-scan.mjs            # report only
//   node apps/api/db-fixes/0065-curated-full-scan.mjs --apply    # write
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

const data = JSON.parse(readFileSync(new URL("./0065-curated-full-scan.json", import.meta.url), "utf8"));
const db = new DatabaseSync(databaseFile, { readOnly: !apply });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const problems = [];
const writes = [];
const counts = { definitions: 0, sentences: 0, entries: 0, verb_headers: 0 };

// ---------------------------------------------------------------- definitions

const definitionsOf = db.prepare(
  "SELECT rank, definition, review_note FROM curated_definitions WHERE entry_key = ? ORDER BY rank",
);
const examplesOf = db.prepare(
  "SELECT rank, latin, english FROM curated_definition_examples WHERE entry_key = ? ORDER BY rank, position",
);

for (const { key, before, after, later } of data.definitions) {
  const rows = definitionsOf.all(key);
  const examples = examplesOf.all(key);
  const now = rows.map((row) => [
    row.definition,
    ...examples.filter((e) => e.rank === row.rank).map((e) => [e.latin, e.english]),
  ]);
  if (same(now, after) || (later && same(now, later))) continue;
  if (!same(now, before)) {
    problems.push(`${key}: definitions are neither the old nor the new ones`);
    continue;
  }
  counts.definitions += 1;
  const noteFor = new Map(rows.map((row) => [row.definition, row.review_note]));
  writes.push(() => {
    db.prepare("DELETE FROM curated_definition_examples WHERE entry_key = ?").run(key);
    db.prepare("DELETE FROM curated_definitions WHERE entry_key = ?").run(key);
    after.forEach(([definition, ...list], index) => {
      db.prepare("INSERT INTO curated_definitions (entry_key, rank, definition, review_note) VALUES (?, ?, ?, ?)").run(
        key,
        index + 1,
        definition,
        noteFor.get(definition) ?? null,
      );
      list.forEach(([latin, english], position) => {
        db.prepare(
          "INSERT INTO curated_definition_examples (entry_key, rank, position, latin, english) VALUES (?, ?, ?, ?, ?)",
        ).run(key, index + 1, position + 1, latin, english);
      });
    });
  });
}

// ---------------------------------------------------------------- sentences

const sentenceOf = db.prepare("SELECT latin, english FROM curated_sentences WHERE entry_key = ?");
for (const [key, before, after, later] of data.sentences) {
  const row = sentenceOf.get(key);
  const now = row ? [row.latin, row.english] : null;
  if (same(now, after) || (later && same(now, later))) continue;
  if (!same(now, before)) {
    problems.push(`${key}: the sentence is neither the old nor the new one`);
    continue;
  }
  counts.sentences += 1;
  writes.push(() => {
    if (after) {
      db.prepare("UPDATE curated_sentences SET latin = ?, english = ?, third_note = NULL WHERE entry_key = ?").run(
        ...after,
        key,
      );
    } else db.prepare("DELETE FROM curated_sentences WHERE entry_key = ?").run(key);
  });
}
for (const [key, reason] of data.skips) {
  writes.push(() => {
    db.prepare("INSERT OR IGNORE INTO curated_skips (entry_key, layer, reason) VALUES (?, 'sentences', ?)").run(
      key,
      reason,
    );
  });
}

// ---------------------------------------------------------------- headwords

const COLUMNS = new Set([
  "part_of_speech",
  "title_orthography",
  "title_genitive",
  "declension",
  "gender",
  "main_notes",
]);
for (const [key, fields] of data.entries) {
  const row = db.prepare("SELECT * FROM entries WHERE entry_key = ?").get(key);
  if (!row) {
    problems.push(`${key}: no such entry`);
    continue;
  }
  let changed = false;
  for (const [column, [before, after]] of Object.entries(fields)) {
    if (!COLUMNS.has(column)) throw new Error(`${key}: unknown column ${column}`);
    if (row[column] === after) continue;
    if (row[column] !== before) {
      problems.push(`${key}: ${column} is ${JSON.stringify(row[column])}, neither the old nor the new value`);
      continue;
    }
    changed = true;
    writes.push(() => db.prepare(`UPDATE entries SET ${column} = ? WHERE entry_key = ?`).run(after, key));
  }
  if (changed) counts.entries += 1;
}

for (const [key, parts] of data.verb_headers) {
  const row = db.prepare("SELECT principal_parts FROM verb_headers WHERE entry_key = ?").get(key);
  if (row?.principal_parts === parts) continue;
  counts.verb_headers += 1;
  writes.push(() => {
    db.prepare("INSERT OR REPLACE INTO verb_headers (entry_key, principal_parts) VALUES (?, ?)").run(key, parts);
  });
}

if (problems.length) {
  console.error(`0065: ${problems.length} row(s) changed since the file was written:\n  ${problems.join("\n  ")}`);
  process.exit(1);
}
if (apply) {
  db.exec("BEGIN");
  for (const write of writes) write();
  db.exec("COMMIT");
}
db.close();
console.log(
  `${apply ? "corrected" : "would correct"} the definitions of ${counts.definitions} entries, ` +
    `${counts.sentences} sentences, ${counts.entries} headwords and ${counts.verb_headers} principal parts`,
);
