// Lewis & Short text and sense nesting for 25 common words, checked against the source.
//
// 25 words drawn at random from the vocabulary ladder (procul, equus, cubiculum,
// disputo, horreum, vigil, pila "ball", agnus, cado, voco, arbitror, taurus, cinis,
// sero "sow", avis, versus "verse", vilicus, velox, custodio, filius, sapiens,
// motus, sepulcrum, nobilis, bubo) were compared, sense by sense, with the Perseus
// TEI edition of Lewis & Short (PerseusDL/lexica,
// CTS_XML_TEI/perseus/pdllex/lat/ls/lat.ls.perseus-eng2.xml), which the imported
// JSON was converted from. Words and citations matched; these did not:
//
// 1. Spacing. The converter dropped the space between a quotation and its
//    citation ("quam maximis,Cic. Fin."), and between a quotation and its
//    translation ("cadentia,uttered"). 102 senses of these entries get Perseus's
//    spacing back; only whitespace changes (the audit's "quotation glued to its
//    citation" finding, which covers about half the dictionary).
// 2. Keying slips that Perseus shares, fixed to the printed reading:
//    cado "concus sa est" (concussa), "Ab sol." (Absol.), "Cic. Leg .2" (Leg. 2),
//    "collum allcujus" (alicujus); taurus "scaribaei" (scarabaei); cubiculum
//    "sleepingchamber" and vilicus "countryhouse" (hyphen lost at a line break).
// 3. disputo's first sense was just "A.": the "a." of "v. n. and a." split off
//    the part of speech and capitalized. It is removed.
// 4. Senses nested at the wrong level. L&S's labels fix the level (I, A, 1, a,
//    (a)); Perseus tagged some at the wrong one, so the word page showed them out
//    of place: equus II. F, cado II. F and G, taurus II. F, and arbitror II. B
//    were top-level senses; cado F 2, arbitror b, cinis (b), custodio (g) and
//    motus (b) sat under their own elder sibling. Each moves under its real parent;
//    the entry's ordinal, depth, path and sort_key are then renumbered.
// 5. bubo1's gender "M.f.comm" showed as "common / masculine". L&S: "m. (f. only
//    once Verg. A. 4, 462 ... given erroneously by Prisc. ... as comm.)": masculine.
//
// Data: 0044-lewis-short-sample-audit.json. A text changes only while it still
// reads as before, and a move only while the sense is under another parent, so a
// second run changes nothing.
//
// Usage (from the repo root):
//   node apps/api/db-fixes/0044-lewis-short-sample-audit.mjs            # report only
//   node apps/api/db-fixes/0044-lewis-short-sample-audit.mjs --apply    # write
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
const data = JSON.parse(readFileSync(resolve(here, "0044-lewis-short-sample-audit.json"), "utf8"));

const db = new DatabaseSync(databaseFile);
const sensesOf = db.prepare(
  `SELECT sense_id, parent_sense_id, ordinal, depth, path, sort_key, sense_text FROM senses WHERE entry_key = ? ORDER BY sort_key`,
);
const setText = db.prepare(`UPDATE senses SET sense_text = ? WHERE sense_id = ?`);
const setParent = db.prepare(`UPDATE senses SET parent_sense_id = ? WHERE sense_id = ?`);
const removeSense = db.prepare(`DELETE FROM senses WHERE sense_id = ?`);
const setPlace = db.prepare(`UPDATE senses SET ordinal = ?, depth = ?, path = ?, sort_key = ? WHERE sense_id = ?`);

const counts = { texts: 0, deleted: 0, moved: 0, renumbered: 0, fields: 0 };
const warnings = [];
const restructured = new Set();

/** The one sense whose text is `text`, or else the one that starts with it. */
function findSense(rows, text, key) {
  const exact = rows.filter((row) => row.sense_text === text);
  if (exact.length === 1) return exact[0];
  const prefixed = rows.filter((row) => (row.sense_text ?? "").startsWith(text));
  if (prefixed.length === 1) return prefixed[0];
  warnings.push(`${key}: ${prefixed.length || exact.length} senses match "${text}"; skipped`);
  return null;
}

db.exec("BEGIN");
try {
  for (const { entry_key: key, old, new: next } of data.senseText) {
    const rows = sensesOf.all(key);
    const current = rows.filter((row) => row.sense_text === old);
    if (current.length === 1) {
      setText.run(next, current[0].sense_id);
      counts.texts++;
    } else if (!rows.some((row) => row.sense_text === next)) {
      warnings.push(`${key}: sense "${old.slice(0, 40)}..." not found; skipped`);
    }
  }

  for (const { entry_key: key, text } of data.deleteSenses) {
    const rows = sensesOf.all(key);
    const row = rows.find((r) => r.sense_text === text);
    if (!row) continue;
    if (rows.some((r) => r.parent_sense_id === row.sense_id)) {
      warnings.push(`${key}: sense "${text}" has children; not removed`);
      continue;
    }
    removeSense.run(row.sense_id);
    counts.deleted++;
    restructured.add(key);
  }

  for (const { entry_key: key, sense, parent } of data.reparent) {
    const rows = sensesOf.all(key);
    const child = findSense(rows, sense, key);
    const newParent = findSense(rows, parent, key);
    if (!child || !newParent) continue;
    if (child.parent_sense_id === newParent.sense_id) continue;
    setParent.run(newParent.sense_id, child.sense_id);
    counts.moved++;
    restructured.add(key);
  }

  // Number each restructured entry the way the import does: ordinal among siblings,
  // depth from the root, path "3.6.1", sort_key "03.06.01". Document order is the
  // old sort_key order, which the moves above keep.
  for (const key of restructured) {
    const rows = sensesOf.all(key);
    const children = new Map([[null, []]]);
    for (const row of rows) children.set(row.sense_id, []);
    for (const row of rows) (children.get(row.parent_sense_id) ?? children.get(null)).push(row);
    const walk = (list, path, sortKey, depth) =>
      list.forEach((row, index) => {
        const ordinal = index + 1;
        const nextPath = path ? `${path}.${ordinal}` : String(ordinal);
        const nextSort = (sortKey ? `${sortKey}.` : "") + String(ordinal).padStart(2, "0");
        if (row.ordinal !== ordinal || row.depth !== depth || row.path !== nextPath || row.sort_key !== nextSort) {
          setPlace.run(ordinal, depth, nextPath, nextSort, row.sense_id);
          counts.renumbered++;
        }
        walk(children.get(row.sense_id), nextPath, nextSort, depth + 1);
      });
    walk(children.get(null), "", "", 0);
  }

  for (const { entry_key: key, column, old, new: next } of data.entryFields) {
    if (!/^[a-z_]+$/.test(column)) throw new Error(`bad column ${column}`);
    const result = db.prepare(`UPDATE entries SET ${column} = ? WHERE entry_key = ? AND ${column} = ?`).run(next, key, old);
    counts.fields += Number(result.changes);
  }

  db.exec(apply ? "COMMIT" : "ROLLBACK");
} catch (error) {
  db.exec("ROLLBACK");
  throw error;
}
db.close();

const verb = apply ? "" : "would ";
console.log(
  `${verb}update ${counts.texts} sense texts, remove ${counts.deleted} senses, move ${counts.moved} senses ` +
    `(${counts.renumbered} renumbered), change ${counts.fields} entry fields`,
);
for (const warning of warnings) console.log(`  warning: ${warning}`);
