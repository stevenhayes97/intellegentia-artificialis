// db-fix 0073: errors in Lewis & Short entries from aequanimitas to amicitia, found by /praetor and
// checked one by one. The Perseus edition has nearly all the same slips, so comparing with it
// (0062, 0064, 0069) could not find them.
//
//   edits        [entry_key, before, after], in a definition or in the entry's main notes.
//   lines        [entry_key, stub, line]: the only definition was a stub ("Init."), the end of a
//                line that says something of its own ("ălid for aliud, v. 2. alius init."); it
//                becomes the whole line. 0052 links these entries to the article they name.
//   fields       [entry_key, columns]: the entry's own grammar.
//   splits       an article printed at the end of another one becomes an entry.
//   remove       [entry_key, start]: the definition it leaves behind, when that is a row of its own.
//   headers      [entry_key, opening line]. The opening lines that 0064 and 0069 write on every run
//                are corrected in their own data files.
//   dropHeaders  entries whose definition now holds the whole printed line.
//
// A second run changes nothing.
//
// Usage (from the repo root):
//   node apps/api/db-fixes/0073-praetor-third-batch.mjs            # report only
//   node apps/api/db-fixes/0073-praetor-third-batch.mjs --apply    # write
//   ... --db /tmp/copy.db

import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const dbArg = args.indexOf("--db");
const file = dbArg >= 0 ? args[dbArg + 1] : fileURLToPath(new URL("../lewis_short.db", import.meta.url));
const data = JSON.parse(readFileSync(new URL("./0073-praetor-third-batch.json", import.meta.url), "utf8"));

const db = new DatabaseSync(file);
const senses = db.prepare("SELECT sense_id AS id, sense_text AS text FROM senses WHERE entry_key = ?");
const notes = db.prepare("SELECT entry_key AS id, main_notes AS text FROM entries WHERE entry_key = ?");
const setSense = db.prepare("UPDATE senses SET sense_text = ? WHERE sense_id = ?");
const setNotes = db.prepare("UPDATE entries SET main_notes = ? WHERE entry_key = ?");
const setHeader = db.prepare(
  `INSERT INTO lewis_short_headers (entry_key, header) VALUES (?, ?)
   ON CONFLICT (entry_key) DO UPDATE SET header = excluded.header WHERE header <> excluded.header`,
);
const counts = { words: 0, entries: 0, headers: 0 };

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
  for (const [key, stub, line] of data.lines) {
    const row = senses.all(key).find((r) => r.text === stub);
    if (!row) continue;
    setSense.run(line, row.id);
    counts.words++;
  }
}

function removeRows() {
  const remove = db.prepare(
    `DELETE FROM senses WHERE sense_id = ?1
     AND NOT EXISTS (SELECT 1 FROM senses WHERE parent_sense_id = ?1)`,
  );
  for (const [key, start] of data.remove) {
    const row = senses.all(key).find((r) => r.text?.startsWith(start));
    if (row) counts.words += Number(remove.run(row.id).changes);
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

function splitEntry({ from, forms, entry, header, sense }) {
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
  removeRows();
  setFields();
  for (const split of data.splits) splitEntry(split);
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
  `0073: ${apply ? "" : "would "}correct ${counts.words} texts and ${counts.entries} entries, set ${counts.headers} opening lines`,
);
