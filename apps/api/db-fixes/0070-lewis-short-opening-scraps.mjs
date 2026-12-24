// db-fix 0070: drop the end of an article's opening line filed as definition 1.
//
// The import split the opening line of some entries at the first italic word, so that hio
// began "1. A. [weakened from ΧΑΩ ...]" and simulo "1. similis." instead of a meaning. Found by
// comparing every entry with the Perseus TEI edition (PerseusDL/lexica,
// lat.ls.perseus-eng2.xml), where such text stands before the article's own "I".
//
//   remove   [entry_key, text]: a first row that is only such a scrap. Rows under it move up
//            one level, and the entry is renumbered. A row that also holds a meaning
//            ("V. a., to blow together") is not here.
//   headers  [entry_key, opening line], with the scrap back in its place. The words that 0064
//            or 0069 already gives an opening line are corrected in its own data file, since
//            it writes them again on every run.
//
// A second run changes nothing.
//
// Usage (from the repo root):
//   node apps/api/db-fixes/0070-lewis-short-opening-scraps.mjs            # report only
//   node apps/api/db-fixes/0070-lewis-short-opening-scraps.mjs --apply    # write
//   ... --db /tmp/copy.db

import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const dbArg = args.indexOf("--db");
const file = dbArg >= 0 ? args[dbArg + 1] : fileURLToPath(new URL("../lewis_short.db", import.meta.url));
const data = JSON.parse(readFileSync(new URL("./0070-lewis-short-opening-scraps.json", import.meta.url), "utf8"));

const db = new DatabaseSync(file);
const hasEntry = db.prepare("SELECT 1 FROM entries WHERE entry_key = ?");
const sensesOf = db.prepare(
  "SELECT sense_id, parent_sense_id, sense_text FROM senses WHERE entry_key = ? ORDER BY sort_key",
);
const letGo = db.prepare("UPDATE senses SET parent_sense_id = NULL WHERE parent_sense_id = ?");
const removeSense = db.prepare("DELETE FROM senses WHERE sense_id = ?");
const setPlace = db.prepare("UPDATE senses SET ordinal = ?, depth = ?, path = ?, sort_key = ? WHERE sense_id = ?");
const setHeader = db.prepare(
  `INSERT INTO lewis_short_headers (entry_key, header) VALUES (?, ?)
   ON CONFLICT (entry_key) DO UPDATE SET header = excluded.header WHERE header <> excluded.header`,
);
const counts = { removed: 0, headers: 0 };

/** Numbers the rows as the import does: ordinal among siblings, depth, path "3.6", sort_key "03.06". */
function renumber(rows) {
  const placed = new Map([[null, { depth: -1, path: "", sortKey: "", children: 0 }]]);
  for (const row of rows) {
    const parent = placed.get(row.parent_sense_id);
    const ordinal = ++parent.children;
    const at = {
      depth: parent.depth + 1,
      path: parent.path ? `${parent.path}.${ordinal}` : String(ordinal),
      sortKey: (parent.sortKey ? `${parent.sortKey}.` : "") + String(ordinal).padStart(2, "0"),
      children: 0,
    };
    placed.set(row.sense_id, at);
    setPlace.run(ordinal, at.depth, at.path, at.sortKey, row.sense_id);
  }
}

db.exec("BEGIN");
try {
  for (const [key, text] of data.remove) {
    const [first, ...rest] = sensesOf.all(key);
    // Never the only row, and only while it still reads as the scrap did.
    if (first?.sense_text !== text || !rest.length) continue;
    letGo.run(first.sense_id);
    removeSense.run(first.sense_id);
    counts.removed++;
    renumber(rest.map((row) => (row.parent_sense_id === first.sense_id ? { ...row, parent_sense_id: null } : row)));
  }
  for (const [key, header] of data.headers)
    if (hasEntry.get(key)) counts.headers += Number(setHeader.run(key, header).changes);
  db.exec(apply ? "COMMIT" : "ROLLBACK");
} catch (error) {
  db.exec("ROLLBACK");
  throw error;
}
db.close();

console.log(
  `0070: ${apply ? "" : "would "}remove ${counts.removed} opening-line scraps, set ${counts.headers} opening lines`,
);
