// Relabel the entries whose header in main_notes contradicts their part_of_speech.
//
// The audit check "Labelled rows whose header contradicts the label" listed 37
// rows after fix 0017. Each was read by hand:
//
//   verb (7)        a verb header that parseVerbHeader() misses because a
//                   parenthesis follows the lemma ("col-lĭgo (conl-), lēgi,
//                   lectum, 3"); the old label belonged to a derived word.
//   adjective (23)  an adjective header ("parvŭlus, a, um", "con-fīnis (...), e")
//                   under a label taken from its adverb (parvulus, longulus:
//                   "adverb"), its substantive use (novellus, ullus: "Subst.")
//                   or a later sense (primus: "prep.adv.adv."). After the
//                   relabel, fix 0004 is run again so these rows get their
//                   headword, endings and declension like every other adjective.
//
// Left as they are, because the label is right and the "header" is not one:
//   ollus           pronoun ("old form for ille"); its a, um is correct
//   Olynthus        a town; "or -os, 1" is not a conjugation
//   em2, inulte, pronuper, tempestivo
//                   "1"/"3" is a line number in a citation ("Ter. Ad. 5, 3")
//   incommodesticus "a comically formed word for incommodus" has no header
//
// Only rows whose label is still not the target are touched, so a second run
// changes nothing.
//
// Usage (from the repo root):
//   node apps/api/db-fixes/0018-header-contradicts-label.mjs            # report only
//   node apps/api/db-fixes/0018-header-contradicts-label.mjs --apply    # write to lewis_short.db
//   ... --db /tmp/copy.db                                               # target a copy

import { spawnSync } from "node:child_process";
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

const LABELS = {
  verb: ["aspernor", "colligo1", "comminiscor", "exsecror", "exsulto", "negotior", "operor"],
  adjective: [
    "aliquantulus",
    "bardus",
    "confinis",
    "confragosus",
    "consocius",
    "deruptus",
    "desidiosus",
    "ischiadicus",
    "longiusculus",
    "longulus",
    "mendicus",
    "mundulus",
    "necopinatus",
    "nitidiusculus",
    "nonus",
    "novellus1",
    "parvulus",
    "paululus",
    "pauxillulus",
    "pressulus",
    "primus",
    "totus1",
    "ullus",
  ],
};

const db = new DatabaseSync(databaseFile, { readOnly: !apply });
const select = db.prepare("SELECT entry_key, part_of_speech FROM entries WHERE entry_key = ?");
const update = db.prepare("UPDATE entries SET part_of_speech = ? WHERE entry_key = ? AND part_of_speech IS NOT ?");

const pending = [];
for (const [label, keys] of Object.entries(LABELS)) {
  for (const key of keys) {
    const row = select.get(key);
    if (!row) {
      console.log(`  missing      ${key}`);
      continue;
    }
    if (row.part_of_speech !== label) pending.push({ key, from: row.part_of_speech, to: label });
  }
}

for (const p of pending) console.log(`  ${p.key}: ${p.from ?? "∅"} → ${p.to}`);
console.log(`rows to relabel: ${pending.length}`);

if (!apply) {
  console.log("dry run; pass --apply to write");
  process.exit(0);
}

db.exec("BEGIN");
for (const p of pending) update.run(p.to, p.key, p.to);
db.exec("COMMIT");
db.close();
console.log(`relabelled ${pending.length} rows in ${databaseFile}`);

// The new adjectives still have no headword, endings or declension; 0004 fills
// exactly those rows (label mentions adj, title_orthography empty).
if (pending.some((p) => p.to === "adjective")) {
  const fix0004 = fileURLToPath(new URL("./0004-adjective-headers.mjs", import.meta.url));
  const result = spawnSync(process.execPath, ["--no-warnings", fix0004, "--apply", "--db", databaseFile], {
    stdio: "inherit",
  });
  if (result.status !== 0) process.exit(result.status ?? 1);
}
