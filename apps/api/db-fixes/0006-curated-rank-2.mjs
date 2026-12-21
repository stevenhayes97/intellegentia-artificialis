// Close the missing rank 2 in curated_definitions.
//
// curated_definitions holds ranked English glosses (rank 1..10, most often met
// first). In 7,464 of 11,774 entries the ranks have a gap, and every gap is
// the same one: rank 2 is missing, so the ranks run 1, 3, 4, ... Rank 2 has
// 2,032 rows against 9,078 at rank 3. The learner_entries view reads gloss_2
// from rank 2, so none of these entries shows a second gloss.
//
// Every gap entry was reviewed against its Lewis & Short senses and given one
// decision, recorded in 0006-curated-rank-2.tsv (entry_key, action, definition):
//
//   SHIFT  the default. No common sense is missing, so the gap is closed by
//          renumbering ranks 3 -> 2, 4 -> 3, ... for that entry.
//   ADD    L&S has a sense a reader meets more often than the current rank 3
//          that neither rank 1 nor ranks 3+ cover. The definition in the TSV is
//          inserted as the new rank 2 (review_note stays NULL) and the other
//          ranks are left where they are.
//
// Only entries that still have the rank-2 gap are touched, so a second run
// changes nothing. A TSV key that is not a current gap entry stops the run
// before anything is written, unless that entry is already repaired (its
// ranks run 1..N and, for ADD, rank 2 holds the TSV text), which is reported
// as "already done". SHIFT renumbers in ascending rank order inside one
// transaction so the (entry_key, rank) primary key never collides.
//
// Usage (from the repo root):
//   node apps/api/db-fixes/0006-curated-rank-2.mjs                 # report only
//   node apps/api/db-fixes/0006-curated-rank-2.mjs --verbose       # list every entry
//   node apps/api/db-fixes/0006-curated-rank-2.mjs --apply         # write to lewis_short.db
//   node apps/api/db-fixes/0006-curated-rank-2.mjs --apply --db /tmp/copy.db   # write to a copy

import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const verbose = args.includes("--verbose");
const dbFlag = args.indexOf("--db");
if (dbFlag !== -1 && !args[dbFlag + 1]) fail("--db needs a path");
const databaseFile = dbFlag === -1 ? fileURLToPath(new URL("../lewis_short.db", import.meta.url)) : args[dbFlag + 1];
const tsvFile = fileURLToPath(new URL("./0006-curated-rank-2.tsv", import.meta.url));

function fail(message) {
  console.error(`error: ${message}`);
  process.exit(1);
}

// --- read the decisions -----------------------------------------------------

const lines = readFileSync(tsvFile, "utf8")
  .split("\n")
  .filter((line) => line.trim() !== "");
if (lines.shift() !== "entry_key\taction\tdefinition") fail("TSV header must be entry_key<TAB>action<TAB>definition");

const decisions = new Map();
for (const [i, line] of lines.entries()) {
  const [key, action, definition = "", ...extra] = line.split("\t");
  const where = `TSV line ${i + 2} (${key})`;
  if (extra.length) fail(`${where}: too many columns`);
  if (decisions.has(key)) fail(`${where}: duplicate entry_key`);
  if (action === "ADD") {
    if (definition.trim() === "") fail(`${where}: ADD needs a definition`);
    if (definition !== definition.trim()) fail(`${where}: definition has surrounding whitespace`);
  } else if (action === "SHIFT") {
    if (definition !== "") fail(`${where}: SHIFT must have an empty definition`);
  } else {
    fail(`${where}: action must be ADD or SHIFT, got "${action}"`);
  }
  decisions.set(key, { action, definition });
}

// --- compare with the database ---------------------------------------------

const db = new DatabaseSync(databaseFile, { readOnly: !apply });

const gapKeys = new Set(
  db
    .prepare("SELECT entry_key FROM curated_definitions GROUP BY entry_key HAVING MAX(rank) <> COUNT(*)")
    .all()
    .map((r) => r.entry_key),
);
const entryExists = db.prepare("SELECT 1 FROM entries WHERE entry_key = ?");
const ranksOf = db.prepare("SELECT rank, definition FROM curated_definitions WHERE entry_key = ? ORDER BY rank");

// Keys a later fix repaired; the decision was applied under the old key, so a
// re-run checks the entry under its new one (0060: ferruumino -> ferrumino).
const renamedLater = new Map([["ferruumino", "ferrumino"]]);

const todo = [];
const alreadyDone = [];
const unknown = [];
for (const [key, decision] of decisions) {
  if (gapKeys.has(key)) {
    todo.push({ key, ...decision });
    continue;
  }
  // Not a gap entry now: fine only if this TSV has already been applied to it.
  const renamed = renamedLater.get(key);
  const rows = ranksOf.all(renamed && !entryExists.get(key) ? renamed : key);
  // A later fix may have split the word into numbered homographs (0015: hic ->
  // hic1 + hic2); the decision was applied before the split.
  if (rows.length === 0 && entryExists.get(`${key}1`)) {
    alreadyDone.push(key);
    continue;
  }
  const contiguous = rows.length > 0 && rows.every((r, i) => r.rank === i + 1);
  const added = decision.action === "ADD" && rows[1]?.definition === decision.definition;
  if (contiguous && (decision.action === "SHIFT" || added)) alreadyDone.push(key);
  else unknown.push(key);
}
if (unknown.length) {
  fail(
    `${unknown.length} TSV key(s) are not current gap entries (and not already repaired): ${unknown.slice(0, 10).join(", ")}${unknown.length > 10 ? ", ..." : ""}`,
  );
}
const undecided = [...gapKeys].filter((key) => !decisions.has(key));
if (undecided.length) {
  console.warn(
    `warning: ${undecided.length} gap entries have no TSV decision and are left alone: ${undecided.slice(0, 10).join(", ")}`,
  );
}

const adds = todo.filter((t) => t.action === "ADD");
const shifts = todo.filter((t) => t.action === "SHIFT");

console.log(`database:                     ${databaseFile}`);
console.log(`TSV decisions:                ${decisions.size}`);
console.log(`entries with a rank-2 gap:    ${gapKeys.size}`);
console.log(`  to repair now:              ${todo.length}`);
console.log(`    SHIFT (renumber 3+ down): ${shifts.length}`);
console.log(`    ADD (insert rank 2):      ${adds.length}`);
console.log(`  already repaired:           ${alreadyDone.length}`);

function show(entry) {
  const ranks = ranksOf.all(entry.key).map((r) => `${r.rank}: ${r.definition.slice(0, 40)}`);
  const result =
    entry.action === "ADD" ? `ADD rank 2 = "${entry.definition}"` : `SHIFT ${ranks.length} ranks to 1..${ranks.length}`;
  return `${entry.key.padEnd(14)} ${result}\n${" ".repeat(15)}now: ${ranks.slice(0, 3).join(" | ")}`;
}

console.log("\nexamples:");
for (const entry of [...adds.slice(0, 3), ...shifts.slice(0, 3)]) console.log(`  ${show(entry)}`);

if (verbose) {
  console.log("\n--- every entry to repair");
  for (const entry of todo) console.log(show(entry));
}

if (!apply) {
  console.log("\nDry run. Pass --apply to write these changes.");
  process.exit(0);
}

// --- write ------------------------------------------------------------------

const insertRank2 = db.prepare(
  "INSERT INTO curated_definitions (entry_key, rank, definition, review_note) VALUES (?, 2, ?, NULL)",
);
const moveRank = db.prepare("UPDATE curated_definitions SET rank = ? WHERE entry_key = ? AND rank = ?");

db.exec("BEGIN");
try {
  let added = 0;
  let moved = 0;
  for (const entry of todo) {
    // Re-check inside the transaction: only entries that still lack rank 2.
    const ranks = ranksOf.all(entry.key).map((r) => r.rank);
    const expected = ranks.map((_, i) => (i === 0 ? 1 : i + 2));
    if (ranks.length === 0 || ranks.join() !== expected.join()) {
      throw new Error(`${entry.key}: expected ranks 1, 3, 4, ... but found ${ranks.join(",")}`);
    }
    if (entry.action === "ADD") {
      insertRank2.run(entry.key, entry.definition);
      added += 1;
    } else {
      // Ascending order: each target rank (r - 1) was just vacated, so no collision.
      for (const rank of ranks.filter((r) => r > 2)) {
        moveRank.run(rank - 1, entry.key, rank);
        moved += 1;
      }
    }
  }
  const left = Number(
    db
      .prepare(
        "SELECT COUNT(*) AS n FROM (SELECT 1 FROM curated_definitions GROUP BY entry_key HAVING MAX(rank) <> COUNT(*))",
      )
      .get().n,
  );
  db.exec("COMMIT");
  console.log(
    `\nInserted ${added} rank-2 rows, renumbered ${moved} rows across ${shifts.length} entries. Gap entries left: ${left}.`,
  );
} catch (error) {
  db.exec("ROLLBACK");
  fail(`rolled back: ${error.message}`);
}
