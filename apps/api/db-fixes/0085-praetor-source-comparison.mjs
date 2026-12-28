// db-fix 0085: what a full comparison with the Perseus edition and a sixth /praetor batch ('st to
// Asphaltites) found. entry-repairs.mjs says what most parts of the data do.
//
//   edits     two misreadings (geminae Alpes, Atlas), then words still broken where a printed line
//             ended ("Sīsy̆-phĭus"). Hyphens that may be meant are left alone: compounds
//             ("quantum-lĭbet"), words with a prefix whose headword is printed with a hyphen too,
//             Sanskrit forms, and forms an etymology takes apart ("sup-ĭmus, sup-mus").
//   fields    names filed as adjectives because their articles also give one (Aristoteles, Thales).
//   headers   opening lines that name a second spelling the page did not show ("prīmĭpīlāris or
//             prīmōpīlāris").
//   articles  every definition of an entry, as [depth, text]: A1, whose page had one definition of
//             the printed forty-odd (the rest stood in its notes, garbled), and Arethusa, which had
//             lost the town in Macedonia.
//
// The opening lines of A1, Aethiops and Allobrox are corrected in the data of 0064, which writes them.
//
// A second run changes nothing.
//
// Usage (from the repo root):
//   node apps/api/db-fixes/0085-praetor-source-comparison.mjs            # report only
//   node apps/api/db-fixes/0085-praetor-source-comparison.mjs --apply    # write
//   ... --db /tmp/copy.db

import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { repairEntries } from "./entry-repairs.mjs";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const dbArg = args.indexOf("--db");
const file = dbArg >= 0 ? args[dbArg + 1] : fileURLToPath(new URL("../lewis_short.db", import.meta.url));
const dataUrl = new URL("./0085-praetor-source-comparison.json", import.meta.url);

repairEntries({ name: "0085", dataUrl, file, apply });

/** Writes an entry's definitions anew, unless they already read this way. */
function writeArticle(db, key, rows) {
  const current = db.prepare("SELECT depth, sense_text FROM senses WHERE entry_key = ? ORDER BY sort_key").all(key);
  if (JSON.stringify(current.map((r) => [r.depth, r.sense_text])) === JSON.stringify(rows)) return false;
  db.prepare("DELETE FROM senses WHERE entry_key = ?").run(key);
  const insert = db.prepare(
    `INSERT INTO senses (entry_key, parent_sense_id, ordinal, depth, path, sort_key, sense_text)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  );
  const ordinals = [];
  const ids = [];
  for (const [depth, text] of rows) {
    ordinals.length = depth + 1;
    ordinals[depth] = (ordinals[depth] ?? 0) + 1;
    const path = ordinals.join(".");
    const sortKey = ordinals.map((n) => String(n).padStart(2, "0")).join(".");
    const parent = depth ? ids[depth - 1] : null;
    ids[depth] = insert.run(key, parent, ordinals[depth], depth, path, sortKey, text).lastInsertRowid;
  }
  return true;
}

const { articles } = JSON.parse(readFileSync(dataUrl, "utf8"));
const db = new DatabaseSync(file);
db.exec("BEGIN");
const written = Object.entries(articles).filter(([key, rows]) => writeArticle(db, key, rows));
db.exec(apply ? "COMMIT" : "ROLLBACK");
db.close();
console.log(`0085: ${apply ? "" : "would "}write ${written.length} articles anew`);
