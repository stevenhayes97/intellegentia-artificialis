// Give the entries whose key the import cut at a hyphen the whole word as their key.
//
// Lewis & Short prints some compounds with a space before the hyphen ("rĕ -sisto",
// "sŭper -flŭo", "ĭn -aequālis"), and the converter kept only what stood before it, then
// numbered the pieces: resisto was filed as "re3", superfluo as "super11", inaequalis as
// "in5". Their word pages were headed "re" and "super", and typing "resisto" in the search
// box found nothing, because search reads the entry key.
//
// The key is renamed in every table that has an entry_key or target_key column. The verb
// superfluo becomes superfluo2, because the adverb superfluo has a page of its own.
//
// This runs before every other fix, so the lists in the later ones name these words by
// their real keys. A row that already has its new key is left alone, so a second run
// changes nothing.
//
// Usage (from the repo root):
//   node apps/api/db-fixes/0000-truncated-keys.mjs            # report only
//   node apps/api/db-fixes/0000-truncated-keys.mjs --apply    # write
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

const RENAMES = {
  in3: "inactuosus",
  in4: "inaequabilis",
  in5: "inaequalis",
  in6: "inaequatus",
  in7: "inagitabilis",
  in8: "inexaminatus",
  in9: "inexcitus",
  in10: "inexcogitatus",
  in11: "inexpletus",
  in12: "inexplicabilis",
  in13: "inexplicatus",
  in14: "inexploratus",
  in15: "inexputabilis",
  in16: "inexstinctus",
  patri: "patripassiani",
  quadri: "quadripartitio",
  quassati: "quassatipennae",
  re2: "renavigo",
  re3: "resisto",
  super3: "superduco",
  super4: "supereffluo",
  super5: "supereffulgeo",
  super6: "superemineo",
  super7: "superexcellens",
  super8: "superexsulto",
  super9: "superfeto",
  super10: "superfio",
  super11: "superfluo2",
  super12: "supergestus",
  super13: "supergredior",
  super14: "superimmineo",
  super15: "superimpendens",
  umi: "umificus",
  vacue2: "vacuefacio",
};

const db = new DatabaseSync(databaseFile, { readOnly: !apply });
const exists = db.prepare("SELECT 1 FROM entries WHERE entry_key = ?");
const pending = Object.entries(RENAMES).filter(([before]) => exists.get(before));
for (const [before, after] of pending) {
  if (exists.get(after)) throw new Error(`${before}: ${after} is already the key of another entry`);
}

const columns = db
  .prepare(
    `SELECT m.name AS "table", c.name AS "column"
     FROM sqlite_master AS m JOIN pragma_table_info(m.name) AS c
     WHERE m.type = 'table' AND c.name IN ('entry_key', 'target_key')`,
  )
  .all();

if (apply && pending.length) {
  db.exec("BEGIN");
  // The rows that point at an entry are renamed one table at a time.
  db.exec("PRAGMA defer_foreign_keys = ON");
  for (const { table, column } of columns) {
    const update = db.prepare(`UPDATE "${table}" SET "${column}" = ? WHERE "${column}" = ?`);
    for (const [before, after] of pending) update.run(after, before);
  }
  db.exec("COMMIT");
}
db.close();
console.log(`${apply ? "renamed" : "would rename"} ${pending.length} cut-off entry keys`);
