// db-fix 0072: errors in Lewis & Short entries from abrogo to aequanimis, found by /praetor and
// checked one by one, and a lost sign in the whole dictionary. The Perseus edition has nearly all
// the same slips, so comparing with it (0062, 0064, 0069) could not find them.
//
//   edits        [entry_key, before, after], in a definition or in the entry's main notes.
//                explicit and descensus1 held only "Fin. !*?."; they get the text printed at the
//                end of the verb's article.
//   trim         [entry_key, start, after]: a definition that begins with `start` and runs on into
//                another word's article becomes `after`.
//   fields       [entry_key, columns]: the entry's own grammar (adhortatus is a noun, ūs, m.).
//   split        an article printed at the end of another one becomes an entry.
//   headers      [entry_key, opening line]. The opening lines that 0064 writes on every run are
//                corrected in its own data file.
//   dropHeaders  entries whose definition now holds the whole printed line.
//
// "!*?" stands where the printed book has a pointing hand before a remark. The sign says nothing to a
// reader, so it goes, in every entry; the few places where it stood for something else are in `edits`.
//
// A second run changes nothing.
//
// Usage (from the repo root):
//   node apps/api/db-fixes/0072-praetor-second-batch.mjs            # report only
//   node apps/api/db-fixes/0072-praetor-second-batch.mjs --apply    # write
//   ... --db /tmp/copy.db

import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const dbArg = args.indexOf("--db");
const file = dbArg >= 0 ? args[dbArg + 1] : fileURLToPath(new URL("../lewis_short.db", import.meta.url));
const data = JSON.parse(readFileSync(new URL("./0072-praetor-second-batch.json", import.meta.url), "utf8"));

const db = new DatabaseSync(file);
const senses = db.prepare("SELECT sense_id AS id, sense_text AS text FROM senses WHERE entry_key = ?");
const notes = db.prepare("SELECT entry_key AS id, main_notes AS text FROM entries WHERE entry_key = ?");
const setSense = db.prepare("UPDATE senses SET sense_text = ? WHERE sense_id = ?");
const setNotes = db.prepare("UPDATE entries SET main_notes = ? WHERE entry_key = ?");
const setHeader = db.prepare(
  `INSERT INTO lewis_short_headers (entry_key, header) VALUES (?, ?)
   ON CONFLICT (entry_key) DO UPDATE SET header = excluded.header WHERE header <> excluded.header`,
);
const counts = { words: 0, signs: 0, entries: 0, headers: 0 };

function editWords() {
  for (const [key, before, after] of data.edits) {
    for (const [rows, set] of [
      [senses.all(key), setSense],
      [notes.all(key), setNotes],
    ]) {
      // "P. a. of" is still there once it reads "P. a. of accingo".
      const row = rows.find((r) => r.text?.includes(before) && !(after.includes(before) && r.text.includes(after)));
      if (!row) continue;
      set.run(
        row.text.replace(before, () => after),
        row.id,
      );
      counts.words++;
    }
  }
  for (const [key, start, after] of data.trim) {
    const row = senses.all(key).find((r) => r.text?.startsWith(start));
    if (!row) continue;
    setSense.run(after, row.id);
    counts.words++;
  }
}

function dropSigns() {
  const drop = (text) =>
    text
      .replace(/\s*!\*\?\.?$/, "")
      .replace(/—\s*!\*\?\s*/g, "—")
      .replace(/\s*!\*\?\s*/g, " ");
  for (const [select, set] of [
    ["SELECT sense_id AS id, sense_text AS text FROM senses WHERE instr(sense_text, '!*?')", setSense],
    ["SELECT entry_key AS id, main_notes AS text FROM entries WHERE instr(main_notes, '!*?')", setNotes],
  ])
    for (const row of db.prepare(select).all()) {
      set.run(drop(row.text), row.id);
      counts.signs++;
    }
}

function setFields() {
  for (const [key, fields] of data.fields) {
    const names = Object.keys(fields);
    const values = Object.values(fields);
    counts.entries += Number(
      db
        .prepare(
          `UPDATE entries SET ${names.map((n) => `${n} = ?`).join(", ")}
           WHERE entry_key = ? AND (${names.map((n) => `${n} IS NOT ?`).join(" OR ")})`,
        )
        .run(...values, key, ...values).changes,
    );
  }
}

function splitEntry() {
  const { from, forms, entry, header, sense } = data.split;
  const dropForm = db.prepare("DELETE FROM entry_forms WHERE entry_key = ? AND form_text = ?");
  for (const form of forms) dropForm.run(from, form);
  if (!notes.get(entry.entry_key)) {
    const names = Object.keys(entry);
    // After the last entry of its file, so no other entry's place changes.
    db.prepare(
      `INSERT INTO entries (${names.join(", ")}, file_index)
       SELECT ${names.map(() => "?").join(", ")}, MAX(file_index) + 1 FROM entries WHERE source_file = ?`,
    ).run(...Object.values(entry), entry.source_file);
    counts.entries++;
  }
  if (!senses.get(entry.entry_key))
    db.prepare(
      "INSERT INTO senses (entry_key, ordinal, depth, path, sort_key, sense_text) VALUES (?, 1, 0, '1', '01', ?)",
    ).run(entry.entry_key, sense);
  counts.headers += Number(setHeader.run(entry.entry_key, header).changes);
}

db.exec("BEGIN");
try {
  editWords();
  dropSigns();
  setFields();
  splitEntry();
  for (const [key, header] of data.headers) counts.headers += Number(setHeader.run(key, header).changes);
  const dropHeader = db.prepare("DELETE FROM lewis_short_headers WHERE entry_key = ?");
  for (const key of data.dropHeaders) counts.headers += Number(dropHeader.run(key).changes);
  db.exec(apply ? "COMMIT" : "ROLLBACK");
} catch (error) {
  db.exec("ROLLBACK");
  throw error;
}
db.close();

console.log(
  `0072: ${apply ? "" : "would "}correct ${counts.words} words, drop the lost sign from ${counts.signs} texts, ` +
    `correct ${counts.entries} entries, set ${counts.headers} opening lines`,
);
