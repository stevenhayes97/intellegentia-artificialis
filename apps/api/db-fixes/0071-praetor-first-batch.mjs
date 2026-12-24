// db-fix 0071: scan errors in Lewis & Short entries from a2 to abrelictus, found by /praetor and
// checked one by one. The Perseus edition has the same slips, so comparing with it (0062, 0064,
// 0069) could not find them: "Abi, Indis me" for "ludis me", "cuttle-stealer" for "cattle-stealer".
//
//   edits   [entry_key, before, after], in a definition or in the entry's main notes. `before`
//           stands once in the entry. The opening line of ab is corrected in 0064's data file,
//           since 0064 writes it again on every run.
//
// A second run changes nothing.
//
// Usage (from the repo root):
//   node apps/api/db-fixes/0071-praetor-first-batch.mjs            # report only
//   node apps/api/db-fixes/0071-praetor-first-batch.mjs --apply    # write
//   ... --db /tmp/copy.db

import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const dbArg = args.indexOf("--db");
const file = dbArg >= 0 ? args[dbArg + 1] : fileURLToPath(new URL("../lewis_short.db", import.meta.url));
const { edits } = JSON.parse(readFileSync(new URL("./0071-praetor-first-batch.json", import.meta.url), "utf8"));

const db = new DatabaseSync(file);
const senses = db.prepare("SELECT sense_id AS id, sense_text AS text FROM senses WHERE entry_key = ?");
const notes = db.prepare("SELECT entry_key AS id, main_notes AS text FROM entries WHERE entry_key = ?");
const setSense = db.prepare("UPDATE senses SET sense_text = ? WHERE sense_id = ?");
const setNotes = db.prepare("UPDATE entries SET main_notes = ? WHERE entry_key = ?");

let changed = 0;
db.exec("BEGIN");
try {
  for (const [key, before, after] of edits) {
    for (const [rows, set] of [
      [senses.all(key), setSense],
      [notes.all(key), setNotes],
    ]) {
      const row = rows.find((r) => r.text?.includes(before));
      if (!row) continue;
      set.run(
        row.text.replace(before, () => after),
        row.id,
      );
      changed++;
    }
  }
  db.exec(apply ? "COMMIT" : "ROLLBACK");
} catch (error) {
  db.exec("ROLLBACK");
  throw error;
}
db.close();

console.log(`0071: ${apply ? "" : "would "}correct ${changed} words`);
