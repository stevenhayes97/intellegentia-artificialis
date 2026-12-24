// db-fix 0062: restore text the import lost, from the Perseus TEI edition of
// Lewis & Short (PerseusDL/lexica, CTS_XML_TEI/perseus/pdllex/lat/ls/lat.ls.perseus-eng2.xml).
//
// Found by comparing every entry with that edition:
//   textPatches  definitions with words cut out of them, mostly the headword of a
//                derived word ("Hence, , , , the disciples of ..."). Each patch only
//                puts back the missing words; the rest of the text, earlier repairs
//                included, is untouched.
//   senseLists   entries whose definitions were missing altogether or in part
//                (rite, pergula, criminor, diu).
//   glued, tails articles that open with a dagger, appended to the end of the word
//                before them (fucus "rock-lichen" under fucosus, gaza under Gavius).
//   entries      those words, and the ones lost to a spelling shared with another
//                word (mannus, a Gallic horse).
//   headwords    the short mark the import stripped from y (sătyrus, sty̆lus), so
//                the pronunciation no longer guesses the vowel.
//   renames      four garbled keys (Ingaevoncs, inter2, per2, astroonomia).
//
// A row is named by the sha1 (first 12 hex digits) of its text before the fix, so
// a change applies only while the text still reads that way: a second run changes
// nothing.
//
// Usage (from the repo root):
//   node apps/api/db-fixes/0062-perseus-restorations.mjs            # report only
//   node apps/api/db-fixes/0062-perseus-restorations.mjs --apply    # write
//   ... --db /tmp/copy.db

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const dbArg = args.indexOf("--db");
const file = dbArg >= 0 ? args[dbArg + 1] : fileURLToPath(new URL("../lewis_short.db", import.meta.url));
const data = JSON.parse(readFileSync(new URL("./0062-perseus-restorations.json", import.meta.url), "utf8"));

const db = new DatabaseSync(file);
const sha = (text) =>
  createHash("sha1")
    .update(text ?? "")
    .digest("hex")
    .slice(0, 12);
const sensesOf = db.prepare(
  "SELECT sense_id, parent_sense_id, ordinal, depth, path, sort_key, sense_text FROM senses WHERE entry_key = ? ORDER BY sort_key",
);
const entryExists = db.prepare("SELECT 1 FROM entries WHERE entry_key = ?");
const setText = db.prepare("UPDATE senses SET sense_text = ? WHERE sense_id = ?");
const removeSense = db.prepare("DELETE FROM senses WHERE sense_id = ?");
const insertSense = db.prepare(
  "INSERT INTO senses (entry_key, parent_sense_id, ordinal, depth, path, sort_key, sense_text) VALUES (?, ?, 0, 0, '', '', ?)",
);
const setPlace = db.prepare(
  "UPDATE senses SET parent_sense_id = ?, ordinal = ?, depth = ?, path = ?, sort_key = ? WHERE sense_id = ?",
);
const counts = { patched: 0, restored: 0, unglued: 0, added: 0, headwords: 0, renamed: 0 };
const pad = (n) => String(n).padStart(2, "0");

/** Rebuild parents and numbering from rows in document order, each with a depth. */
function renumber(rows) {
  const open = []; // the last row placed at each depth
  const children = new Map();
  for (const row of rows) {
    const depth = Math.min(row.depth, open.length);
    const parent = depth ? open[depth - 1] : null;
    const ordinal = (children.get(parent) ?? 0) + 1;
    children.set(parent, ordinal);
    const place = {
      id: row.sense_id,
      path: parent ? `${parent.path}.${ordinal}` : String(ordinal),
      sortKey: parent ? `${parent.sortKey}.${pad(ordinal)}` : pad(ordinal),
    };
    setPlace.run(parent?.id ?? null, ordinal, depth, place.path, place.sortKey, row.sense_id);
    open.length = depth;
    open.push(place);
  }
}

function patchText() {
  const byEntry = Map.groupBy(data.textPatches, ([key]) => key);
  for (const [key, patches] of byEntry) {
    const rows = sensesOf.all(key);
    for (const [, path, old, edits] of patches) {
      const row =
        rows.find((r) => r.path === path && sha(r.sense_text) === old) ?? rows.find((r) => sha(r.sense_text) === old);
      if (!row) continue;
      let text = row.sense_text;
      for (const [start, end, insert] of edits.toReversed()) text = text.slice(0, start) + insert + text.slice(end);
      setText.run(text, row.sense_id);
      row.sense_text = text;
      counts.patched++;
    }
  }
}

// senses: [depth, row index] keeps a row, [depth, text] adds one,
// [depth, row index, text] fills a row the import left empty.
function restoreSenses() {
  for (const { entry_key: key, before, senses } of data.senseLists) {
    const rows = sensesOf.all(key);
    // Text patches above may have changed a row, so compare the count and the new texts.
    const added = senses.filter((s) => typeof s[1] === "string" || s.length === 3).map((s) => s.at(-1));
    if (rows.length !== before.length || added.some((text) => rows.some((r) => r.sense_text === text))) continue;
    const next = senses.map(([depth, ref, fill]) => {
      if (typeof ref === "string") {
        counts.restored++;
        return { depth, sense_id: Number(insertSense.run(key, null, ref).lastInsertRowid) };
      }
      if (fill !== undefined) {
        setText.run(fill, rows[ref].sense_id);
        counts.restored++;
      }
      return { depth, sense_id: rows[ref].sense_id };
    });
    renumber(next);
  }
}

function unglue() {
  const touched = new Set();
  // Find every row before removing any: removal renumbers paths.
  const found = data.glued.flatMap(({ entry_key: key, path, old }) => {
    const rows = sensesOf.all(key);
    const row =
      rows.find((r) => r.path === path && sha(r.sense_text) === old) ?? rows.find((r) => sha(r.sense_text) === old);
    return row ? [{ key, id: row.sense_id }] : [];
  });
  for (const { key, id } of found) {
    removeSense.run(id);
    touched.add(key);
    counts.unglued++;
  }
  for (const key of touched) renumber(sensesOf.all(key));
  for (const { entry_key: key, old, keep } of data.tails) {
    const row = sensesOf.all(key).find((r) => sha(r.sense_text) === old);
    if (!row) continue;
    setText.run(row.sense_text.slice(0, keep), row.sense_id);
    counts.unglued++;
  }
}

function addEntries() {
  const index = db.prepare("SELECT COALESCE(MAX(file_index), 0) + 1 AS n FROM entries WHERE source_file = ?");
  const insert = db.prepare(`
    INSERT INTO entries (entry_key, source_file, file_index, entry_type, part_of_speech, title_orthography,
                         title_genitive, declension, gender, greek_word, main_notes, raw_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  for (const entry of data.entries) {
    const { senses, source_file: source, entry_key: key, ...fields } = entry;
    if (entryExists.get(key)) continue;
    // raw_json mirrors the columns, as the import wrote it.
    const raw = Object.fromEntries(
      Object.entries({ ...fields, key, senses: senses.map(([, text]) => text) }).filter(([, v]) => v !== null),
    );
    insert.run(
      key,
      source,
      index.get(source).n,
      fields.entry_type,
      fields.part_of_speech,
      fields.title_orthography,
      fields.title_genitive,
      fields.declension,
      fields.gender,
      fields.greek_word,
      fields.main_notes,
      JSON.stringify(raw),
    );
    renumber(
      senses.map(([depth, text]) => ({ depth, sense_id: Number(insertSense.run(key, null, text).lastInsertRowid) })),
    );
    counts.added++;
  }
}

function restoreHeadwords() {
  const update = db.prepare("UPDATE entries SET title_orthography = ? WHERE entry_key = ? AND title_orthography = ?");
  for (const [key, old, next] of data.headwords) counts.headwords += Number(update.run(next, key, old).changes);
}

function rename() {
  const tables = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name != 'entries' AND name != 'pronunciations'")
    .all()
    .map((t) => t.name)
    .filter((t) =>
      db
        .prepare(`PRAGMA table_info(${t})`)
        .all()
        .some((c) => c.name === "entry_key"),
    );
  for (const [from, to, headword] of data.renames) {
    if (!entryExists.get(from) || entryExists.get(to)) continue;
    db.prepare("UPDATE entries SET entry_key = ?, title_orthography = ? WHERE entry_key = ?").run(to, headword, from);
    for (const table of tables) db.prepare(`UPDATE ${table} SET entry_key = ? WHERE entry_key = ?`).run(to, from);
    // 0014 (derived) builds the new key's pronunciation.
    db.prepare("DELETE FROM pronunciations WHERE entry_key = ?").run(from);
    counts.renamed++;
  }
}

db.exec("BEGIN");
db.exec("PRAGMA defer_foreign_keys = ON"); // a rename moves a key and its references one table at a time
try {
  patchText();
  restoreSenses();
  unglue();
  addEntries();
  restoreHeadwords();
  rename();
  db.exec(apply ? "COMMIT" : "ROLLBACK");
} catch (error) {
  db.exec("ROLLBACK");
  throw error;
}
db.close();

console.log(
  `${apply ? "" : "would "}patch ${counts.patched} definitions, restore ${counts.restored} senses, ` +
    `unglue ${counts.unglued} rows, add ${counts.added} entries, mark ${counts.headwords} headwords, rename ${counts.renamed}`,
);
