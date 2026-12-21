// Two items left over from the curated-content read in 0059.
//
// 1. coloro rank 3 read Seneca backwards. Ep. 71, 31 says philosophy does its work
//    only if it "animum non coloravit sed infecit": has not merely tinted the mind
//    but dyed it through. colorare is the surface tint and inficere the deep dye
//    (Gaffiot: "colorer légèrement", opposed to inficere). Our gloss had coloro
//    as "to imbue thoroughly", and the example ("sapientia non coloravit sed
//    infecit", "did not truly dye the mind but only tainted it") swapped the two
//    verbs' meanings. The gloss and the example now follow Seneca's own words.
//    0055 leaves the gloss to this fix once its examples are stored.
//
// 2. The converter garbled the verb ferrumino (to solder, cement) into the key
//    ferruumino, and its header into "ferrūumĭno", so the word could not be found
//    by its spelling and its pronunciation was built from the broken form. The
//    related ferruminatio already points to "ferrumino". As 0047 does, the new key
//    is created, every table that references the old one is repointed, and the
//    old row is dropped; the header is repaired; the curated sentence, kept in
//    step with the garbled key by 0059, now spells the verb correctly. The old
//    pronunciation is deleted and 0014 (derived) rebuilds it at the end of
//    run-all. 0006 knows the entry under its new key.
//
// Idempotent: each change runs only while the old reading is still there; the
// rename runs only while the old key exists and the new one does not.
//
// Usage (from the repo root):
//   node apps/api/db-fixes/0060-coloro-and-ferrumino.mjs            # report only
//   node apps/api/db-fixes/0060-coloro-and-ferrumino.mjs --apply    # write
//   ... --db /tmp/copy.db

import { existsSync } from "node:fs";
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

const OLD_KEY = "ferruumino";
const NEW_KEY = "ferrumino";

const db = new DatabaseSync(databaseFile);
const changes = [];
const run = (label, sql, ...params) => {
  if (db.prepare(sql).run(...params).changes) changes.push(label);
};

db.exec("BEGIN");
try {
  // 1. coloro rank 3
  run(
    "coloro rank 3 gloss",
    `UPDATE curated_definitions SET definition = ?
     WHERE entry_key = 'coloro' AND rank = 3 AND definition = ?`,
    "figuratively, to tint only on the surface, as opposed to dyeing through",
    "figuratively, to imbue thoroughly, as opposed to a merely superficial stain",
  );
  run(
    "coloro rank 3 example",
    `UPDATE curated_definition_examples SET latin = ?, english = ?
     WHERE entry_key = 'coloro' AND rank = 3 AND position = 1 AND latin = ?`,
    "animum non coloravit sed infecit",
    "(philosophy) has not merely tinted the mind but dyed it through",
    "sapientia non coloravit sed infecit",
  );

  // 2. ferruumino -> ferrumino
  const exists = db.prepare("SELECT 1 FROM entries WHERE entry_key = ?");
  if (exists.get(OLD_KEY) && exists.get(NEW_KEY)) {
    throw new Error(`${OLD_KEY}: ${NEW_KEY} already exists; not renamed`);
  }
  if (exists.get(OLD_KEY)) {
    // Create the new key first (foreign keys), repoint, then drop the old row.
    db.prepare(
      `INSERT INTO entries (entry_key, source_file, file_index, entry_type, part_of_speech, title_orthography,
                            title_genitive, declension, gender, greek_word, main_notes, raw_json)
       SELECT ?, source_file, file_index, entry_type, part_of_speech, title_orthography,
              title_genitive, declension, gender, greek_word, main_notes, raw_json
       FROM entries WHERE entry_key = ?`,
    ).run(NEW_KEY, OLD_KEY);
    db.prepare("DELETE FROM pronunciations WHERE entry_key = ?").run(OLD_KEY);
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT IN ('entries', 'pronunciations')")
      .all()
      .map((t) => t.name);
    for (const table of tables) {
      const columns = db.prepare(`PRAGMA table_info(${table})`).all();
      for (const column of ["entry_key", "target_key"]) {
        if (columns.some((c) => c.name === column)) {
          db.prepare(`UPDATE ${table} SET ${column} = ? WHERE ${column} = ?`).run(NEW_KEY, OLD_KEY);
        }
      }
    }
    db.prepare("DELETE FROM entries WHERE entry_key = ?").run(OLD_KEY);
    changes.push(`${OLD_KEY} -> ${NEW_KEY}`);
  }
  run(
    "ferrumino header",
    `UPDATE entries SET main_notes = replace(main_notes, 'ferrūumĭno', 'ferrūmĭno')
     WHERE entry_key = ? AND main_notes LIKE 'ferrūumĭno %'`,
    NEW_KEY,
  );
  run(
    "ferrumino sentence",
    `UPDATE curated_sentences SET latin = 'Fistulam ferrumino'
     WHERE entry_key = ? AND latin = 'Fistulam ferruumino'`,
    NEW_KEY,
  );
  db.exec(apply ? "COMMIT" : "ROLLBACK");
} catch (error) {
  db.exec("ROLLBACK");
  throw error;
}
db.close();
console.log(`${apply ? "" : "would "}change ${changes.length}${changes.length ? `: ${changes.join("; ")}` : ""}`);
