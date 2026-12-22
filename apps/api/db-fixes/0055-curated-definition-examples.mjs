// Move Latin usage examples out of curated definitions into their own table.
//
// A curated definition is meant to say in plain English what the word means. Many
// lower-ranked ones also carried a Lewis & Short style quotation after the meaning:
//
//   as an insult, a dolt or blockhead: quid tu huic, asine, auscultas, why listen to him, you ass
//   of material, made of, out of (signum de marmore, a statue of marble)
//
// The quotation is worth keeping, but run into the definition it buries the meaning
// and lets Latin leak into English-gloss search. This fix keeps only the meaning in
// curated_definitions and moves each example (Latin, and its English when there is
// one) to curated_definition_examples, which the word page shows apart from the
// definitions.
//
// 0055-curated-definition-examples.tsv holds one row per example, in order:
// entry_key, rank, gloss (the new definition text), latin, english (may be empty, for
// a bare list of Latin forms such as "illabor, immitto, impello"). It was drafted by
// splitting the old text and then checked by hand; rows where the text after the
// colon is English (lists of senses, "abruptus of ground: sheer, steep") were left
// alone.
//
// Where the old text only repeated rank 1 to give an example (caseus, marmor,
// nausea), the gloss names what the example shows, so no entry lists the same
// definition twice.
//
// A definition is rewritten only while it still holds every Latin example it is
// meant to lose; one that already reads as the gloss is left alone, so a second run
// changes nothing. Once the examples are stored, a definition that holds none of
// their Latin belongs to later fixes (0060 corrects coloro rank 3), and is left
// alone even when it no longer reads as the gloss here. Any other text means the
// curated definition was edited since the file was written, and the fix stops so
// the row can be checked.
//
// Definitions that 0065 rewrote together with their examples are no longer listed here:
// 0065-curated-full-scan.json holds them whole.
//
// Usage (from the repo root):
//   node apps/api/db-fixes/0055-curated-definition-examples.mjs            # report only
//   node apps/api/db-fixes/0055-curated-definition-examples.mjs --apply    # write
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

const here = fileURLToPath(new URL(".", import.meta.url));

/** "entry_key|rank" -> { key, rank, gloss, examples: [{ latin, english }] } in file order. */
const splits = new Map();
for (const line of readFileSync(resolve(here, "0055-curated-definition-examples.tsv"), "utf8").split("\n")) {
  if (!line.trim() || line.startsWith("#") || line.startsWith("entry_key\t")) continue;
  const [key, rank, gloss, latin, english] = line.split("\t");
  if (!key || !/^\d+$/.test(rank ?? "") || !gloss?.trim() || !latin?.trim() || english === undefined) {
    throw new Error(`bad line: ${line}`);
  }
  const id = `${key}|${rank}`;
  const split = splits.get(id) ?? { key, rank: Number(rank), gloss, examples: [] };
  if (split.gloss !== gloss) throw new Error(`${id}: every row of one definition must give the same gloss`);
  split.examples.push({ latin: latin.trim(), english: english.trim() || null });
  splits.set(id, split);
}

const db = new DatabaseSync(databaseFile);
db.exec(`
  CREATE TABLE IF NOT EXISTS curated_definition_examples (
    entry_key TEXT NOT NULL,
    rank INTEGER NOT NULL,
    position INTEGER NOT NULL,
    latin TEXT NOT NULL,
    english TEXT,
    PRIMARY KEY (entry_key, rank, position),
    FOREIGN KEY (entry_key, rank) REFERENCES curated_definitions (entry_key, rank)
  )
`);

const definitionOf = db.prepare(`SELECT definition FROM curated_definitions WHERE entry_key = ? AND rank = ?`);
const exampleCount = db.prepare(
  `SELECT COUNT(*) AS n FROM curated_definition_examples WHERE entry_key = ? AND rank = ?`,
);
const updateDefinition = db.prepare(`UPDATE curated_definitions SET definition = ? WHERE entry_key = ? AND rank = ?`);
const deleteExamples = db.prepare(`DELETE FROM curated_definition_examples WHERE entry_key = ? AND rank = ?`);
const insertExample = db.prepare(
  `INSERT INTO curated_definition_examples (entry_key, rank, position, latin, english) VALUES (?, ?, ?, ?, ?)`,
);

let rewritten = 0;
let examples = 0;
const problems = [];
if (apply) db.exec("BEGIN");
for (const [id, split] of splits) {
  const row = definitionOf.get(split.key, split.rank);
  if (!row) {
    problems.push(`${id}: no curated definition`);
    continue;
  }
  const done = row.definition === split.gloss;
  const stored = exampleCount.get(split.key, split.rank).n === split.examples.length;
  if (done && stored) continue;
  // Reworded by a later fix after this one ran: the examples are already stored and
  // the definition no longer carries them. Restoring the gloss here would undo it.
  if (stored && !split.examples.some((e) => row.definition.includes(e.latin))) continue;
  if (!done) {
    const lost = split.examples.filter((e) => !row.definition.includes(e.latin));
    if (lost.length) {
      problems.push(`${id}: definition no longer holds ${lost.map((e) => JSON.stringify(e.latin)).join(", ")}`);
      continue;
    }
    rewritten++;
  }
  examples += split.examples.length;
  if (!apply) continue;
  if (!done) updateDefinition.run(split.gloss, split.key, split.rank);
  deleteExamples.run(split.key, split.rank);
  split.examples.forEach((e, index) => insertExample.run(split.key, split.rank, index + 1, e.latin, e.english));
}
if (problems.length) {
  if (apply) db.exec("ROLLBACK");
  db.close();
  console.error(
    `0055: ${problems.length} definition(s) changed since the file was written:\n  ${problems.join("\n  ")}`,
  );
  process.exit(1);
}
if (apply) db.exec("COMMIT");
db.close();

console.log(
  `${apply ? "rewrote" : "would rewrite"} ${rewritten} curated definitions, ${apply ? "stored" : "would store"} ${examples} examples`,
);
