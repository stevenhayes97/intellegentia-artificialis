// Damaged headword keys and converter slips found by a scan of the dictionary,
// each checked against the Perseus TEI edition of Lewis & Short
// (PerseusDL/lexica, CTS_XML_TEI/perseus/pdllex/lat/ls/lat.ls.perseus-eng2.xml).
//
// 1. Five entry keys were garbled by the converter, so the word could not be
//    found by its spelling and its pronunciation was built from a broken key:
//      cardu .s              -> carduus        (thistle; Perseus key "carduus")
//      antistro/phe          -> antistrophe    (Beta-code accent slash left in)
//      augu/rius             -> augurius       (same)
//      Hermu aelig;doelig;on -> Hermu Aedoeon  (HTML entities in the key; ligatures
//                                               are spelled out elsewhere: coenon, Oenopion)
//      Regium (Rheg          -> Regium         (key cut at "(Rhēg-)")
//    Each gets its new key, every table that references it is repointed, and the
//    old row is dropped (as 0015 does for hic). title_orthography takes Perseus's
//    headword where ours was broken or missing (carduus, antistrŏphē, augŭrĭus,
//    Hermu Aedoeŏn); Hermu Aedoeon's main_notes held only that headword and is
//    cleared. Pronunciations of the old keys are deleted; 0014 (derived) rebuilds
//    them from the repaired headwords when run-all re-runs it at the end.
//
// 2. Words the converter glued or split where Perseus has them right: a space
//    lost at a page or column break ("theTiber", "alsoOpiciandOpsci", "Aportion",
//    "Lit.Absol.", "n.ostium", "f.res"), a space added inside a quoted word
//    ("ri det", "tur pe", "con dita", "Has drubal", "sucrifice"), and a mis-encoded
//    vowel ("divinạ", "Novạ"; Perseus "divinâ", "Novâ").
//
// 3. Keying slips that Perseus shares, in the same senses, fixed to the printed
//    reading: ab "actate" (aetate, Cic. N. D. 3, 5, 11) and "poct." (poet.),
//    Caucasus "in.habited", Leuctra "Bæotia" (Boeotia). Varro's "tempestutem" in
//    tempestas is the augurs' archaic form he is quoting and stays.
//
//    Data for 2 and 3: 0047-lewis-short-scan-repairs.json, applied by
//    sense-repairs.mjs. A text changes only while it still reads as before.
//
// Idempotent: a rename runs only while the old key exists and the new one does
// not; a text changes only while it still has the old reading.
//
// Usage (from the repo root):
//   node apps/api/db-fixes/0047-lewis-short-scan-repairs.mjs            # report only
//   node apps/api/db-fixes/0047-lewis-short-scan-repairs.mjs --apply    # write
//   ... --db /tmp/copy.db

import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { runSenseRepairs } from "./sense-repairs.mjs";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const dbArg = args.indexOf("--db");
const databaseFile =
  dbArg >= 0 ? resolve(args[dbArg + 1] ?? "") : fileURLToPath(new URL("../lewis_short.db", import.meta.url));
if (!existsSync(databaseFile)) {
  console.error(`database not found: ${databaseFile}`);
  process.exit(1);
}

const RENAMES = [
  { from: "cardu .s", to: "carduus", orthography: "carduus" },
  { from: "antistro/phe", to: "antistrophe", orthography: "antistrŏphē" },
  { from: "augu/rius", to: "augurius", orthography: "augŭrĭus" },
  { from: "Hermu aelig;doelig;on", to: "Hermu Aedoeon", orthography: "Hermu Aedoeŏn", clearNotes: "Hermu aedoeŏn" },
  { from: "Regium (Rheg", to: "Regium", orthography: null },
];
const REFERENCING = [
  "senses",
  "entry_forms",
  "entry_extra",
  "curated_definitions",
  "curated_sentences",
  "curated_skips",
  "curated_tags",
  "curated_plural_senses",
  "verb_headers",
];

const db = new DatabaseSync(databaseFile);
const exists = db.prepare("SELECT 1 FROM entries WHERE entry_key = ?");
const renamed = [];
db.exec("BEGIN");
try {
  for (const { from, to, orthography, clearNotes } of RENAMES) {
    if (!exists.get(from)) continue;
    if (exists.get(to)) {
      console.log(`  warning: ${from}: ${to} already exists; not renamed`);
      continue;
    }
    // Create the new key first (foreign keys), repoint, then drop the old row.
    db.prepare(
      `INSERT INTO entries (entry_key, source_file, file_index, entry_type, part_of_speech, title_orthography,
                            title_genitive, declension, gender, greek_word, main_notes, raw_json)
       SELECT ?, source_file, file_index, entry_type, part_of_speech, coalesce(?, title_orthography),
              title_genitive, declension, gender, greek_word,
              CASE WHEN main_notes = ? THEN '' ELSE main_notes END, raw_json
       FROM entries WHERE entry_key = ?`,
    ).run(to, orthography, clearNotes ?? null, from);
    db.prepare("DELETE FROM pronunciations WHERE entry_key = ?").run(from);
    for (const table of REFERENCING) {
      db.prepare(`UPDATE ${table} SET entry_key = ? WHERE entry_key = ?`).run(to, from);
    }
    db.prepare("DELETE FROM entries WHERE entry_key = ?").run(from);
    renamed.push(`${from} -> ${to}`);
  }
  db.exec(apply ? "COMMIT" : "ROLLBACK");
} catch (error) {
  db.exec("ROLLBACK");
  throw error;
}
db.close();
console.log(`${apply ? "" : "would "}rename ${renamed.length} keys${renamed.length ? `: ${renamed.join(", ")}` : ""}`);

runSenseRepairs({
  dataFile: fileURLToPath(new URL("0047-lewis-short-scan-repairs.json", import.meta.url)),
  databaseFile,
  apply,
});
