// Shared by the Lewis & Short sample-audit fixes (0044, 0045): apply a data file of
// sense-text corrections, sense removals, sense moves, and entry field changes.
//
// Usage from a numbered fix, which parses its own --apply and --db options:
//   import { runSenseRepairs } from "./sense-repairs.mjs";
//   runSenseRepairs({ dataFile, databaseFile, apply });
//
// Data file shape:
//   senseText:    [{ entry_key, old, new }]      text changes only while it still reads `old`
//   deleteSenses: [{ entry_key, text }]          removed only when it has no children
//   reparent:     [{ entry_key, sense, parent }] sense and parent found by exact text, or else
//                                                by a text prefix that matches one sense only
//   entryFields:  [{ entry_key, column, old, new }]
//
// After a removal or move, the entry's senses are renumbered the way the import
// numbers them: ordinal among siblings, depth, path "3.6.1", sort_key "03.06.01".
// A second run changes nothing.

import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

/** dataFile and databaseFile are absolute paths; apply false only reports. */
export function runSenseRepairs({ dataFile, databaseFile, apply }) {
  const data = JSON.parse(readFileSync(dataFile, "utf8"));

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
  const findSense = (rows, text, key) => {
    const exact = rows.filter((row) => row.sense_text === text);
    if (exact.length === 1) return exact[0];
    const prefixed = rows.filter((row) => (row.sense_text ?? "").startsWith(text));
    if (prefixed.length === 1) return prefixed[0];
    warnings.push(`${key}: ${prefixed.length || exact.length} senses match "${text}"; skipped`);
    return null;
  };

  db.exec("BEGIN");
  try {
    for (const { entry_key: key, old, new: next } of data.senseText ?? []) {
      const rows = sensesOf.all(key);
      const current = rows.filter((row) => row.sense_text === old);
      if (current.length === 1) {
        setText.run(next, current[0].sense_id);
        counts.texts++;
      } else if (!rows.some((row) => row.sense_text === next)) {
        warnings.push(`${key}: sense "${old.slice(0, 40)}..." not found; skipped`);
      }
    }

    for (const { entry_key: key, text } of data.deleteSenses ?? []) {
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

    for (const { entry_key: key, sense, parent } of data.reparent ?? []) {
      const rows = sensesOf.all(key);
      const child = findSense(rows, sense, key);
      const newParent = findSense(rows, parent, key);
      if (!child || !newParent) continue;
      if (child.parent_sense_id === newParent.sense_id) continue;
      setParent.run(newParent.sense_id, child.sense_id);
      counts.moved++;
      restructured.add(key);
    }

    // Document order is the old sort_key order, which the moves above keep.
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

    for (const { entry_key: key, column, old, new: next } of data.entryFields ?? []) {
      if (!/^[a-z_]+$/.test(column)) throw new Error(`bad column ${column}`);
      const result = db
        .prepare(`UPDATE entries SET ${column} = ? WHERE entry_key = ? AND ${column} = ?`)
        .run(next, key, old);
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
}
