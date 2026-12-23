// db-fix 0068: repair the Lewis & Short entries of 2,000 words (the 1,500-odd words of the
// tutor's vocabulary ladder, and others that have curated sentences), read against the
// Perseus TEI edition (PerseusDL/lexica, lat.ls.perseus-eng2.xml).
//
//   edits     scan errors ("quemeunque", "fuifil"), words broken at the end of a printed
//             line ("custōdī-tē"), words run together ("accountbooks"), and points missing
//             from an abbreviation ("Hor C. 1, 37"). Each is [entry_key, before, after];
//             `before` carries enough of its context to stand once in the entry. Also the
//             square brackets the import dropped from around an etymology, so that filia
//             read "filius, a daughter" and not "[filius], a daughter".
//   remove    rows that are not definitions: the end of the opening line, filed as
//             definition 1 ("A.", "salus.", "V. dep. a."). Its text is in `headers` now.
//             Also the articles intervectus and intervello, glued to the end of intervallum.
//   insert    printed headings the import dropped (bonus "Melius est.", tertius "Tertĭō."),
//             as [row number after insertion, text].
//   outline   the depth of each definition, one digit per row, where the import hung it
//             under the wrong heading: Lewis & Short's I, A, 1, a, (a) give the level.
//   headers   opening lines cut short, or missing. The words that 0064 already gives an
//             opening line are corrected in its own data file, since it writes them again
//             on every run.
//   entries   intervectus and intervello.
//
// An outline applies only while the entry has the number of rows it was written for. A
// second run changes nothing.
//
// Usage (from the repo root):
//   node apps/api/db-fixes/0068-lewis-short-word-sweep.mjs            # report only
//   node apps/api/db-fixes/0068-lewis-short-word-sweep.mjs --apply    # write
//   ... --db /tmp/copy.db

import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const dbArg = args.indexOf("--db");
const file = dbArg >= 0 ? args[dbArg + 1] : fileURLToPath(new URL("../lewis_short.db", import.meta.url));
const data = JSON.parse(readFileSync(new URL("./0068-lewis-short-word-sweep.json", import.meta.url), "utf8"));

const db = new DatabaseSync(file);
const hasEntry = db.prepare("SELECT 1 FROM entries WHERE entry_key = ?");
const sensesOf = db.prepare(
  "SELECT sense_id, parent_sense_id, ordinal, depth, path, sort_key, sense_text FROM senses WHERE entry_key = ? ORDER BY sort_key",
);
const setText = db.prepare("UPDATE senses SET sense_text = ? WHERE sense_id = ?");
const removeSense = db.prepare("DELETE FROM senses WHERE sense_id = ?");
const insertSense = db.prepare(
  "INSERT INTO senses (entry_key, parent_sense_id, ordinal, depth, path, sort_key, sense_text) VALUES (?, NULL, 0, 0, '', '', ?)",
);
const setPlace = db.prepare(
  "UPDATE senses SET parent_sense_id = ?, ordinal = ?, depth = ?, path = ?, sort_key = ? WHERE sense_id = ?",
);
const counts = { edits: 0, removed: 0, inserted: 0, moved: 0, headers: 0, entries: 0 };
const skipped = [];
const pad = (n) => String(n).padStart(2, "0");

function editWords() {
  for (const [key, before, after] of data.edits) {
    const rows = sensesOf.all(key).filter((r) => r.sense_text !== null);
    // An edit that only adds words still finds `before` once it is made.
    if (after.includes(before) && rows.some((r) => r.sense_text.includes(after))) continue;
    const row = rows.find((r) => r.sense_text.includes(before));
    if (!row) continue;
    setText.run(
      row.sense_text.replace(before, () => after),
      row.sense_id,
    );
    counts.edits++;
  }
}

/** Parents, ordinals, and paths, from rows in document order and the depth of each. */
function place(rows, depths) {
  const open = []; // the last row placed at each depth
  const children = new Map();
  rows.forEach((row, i) => {
    const depth = depths[i];
    const parent = depth ? open[depth - 1] : null;
    const ordinal = (children.get(parent) ?? 0) + 1;
    children.set(parent, ordinal);
    const at = {
      id: row.sense_id,
      path: parent ? `${parent.path}.${ordinal}` : String(ordinal),
      sortKey: parent ? `${parent.sortKey}.${pad(ordinal)}` : pad(ordinal),
    };
    open.length = depth;
    open.push(at);
    if (
      row.parent_sense_id === (parent?.id ?? null) &&
      row.ordinal === ordinal &&
      row.depth === depth &&
      row.path === at.path &&
      row.sort_key === at.sortKey
    )
      return;
    setPlace.run(parent?.id ?? null, ordinal, depth, at.path, at.sortKey, row.sense_id);
    counts.moved++;
  });
}

function rebuildOutlines() {
  const removals = Map.groupBy(data.remove, ([key]) => key);
  for (const [key, digits] of Object.entries(data.outline)) {
    const depths = [...digits].map(Number);
    const added = data.insert[key] ?? [];
    let rows = sensesOf.all(key);
    const gone = (removals.get(key) ?? []).flatMap(([, text]) => rows.find((r) => r.sense_text === text) ?? []);
    const kept = rows.filter((r) => !gone.includes(r));
    const adding = kept.length === depths.length - added.length ? added : [];
    if (kept.length + adding.length !== depths.length) {
      skipped.push(key);
      continue;
    }
    // Rows let go of their parents first, so that a removed one takes no child with it.
    if (gone.length) db.prepare("UPDATE senses SET parent_sense_id = NULL WHERE entry_key = ?").run(key);
    for (const row of gone) removeSense.run(row.sense_id);
    counts.removed += gone.length;
    rows = gone.length ? kept.map((r) => ({ ...r, parent_sense_id: null })) : kept;
    for (const [index, text] of adding) {
      rows.splice(index, 0, { sense_id: Number(insertSense.run(key, text).lastInsertRowid) });
      counts.inserted++;
    }
    place(rows, depths);
  }
}

function addEntries() {
  const index = db.prepare("SELECT COALESCE(MAX(file_index), 0) + 1 AS n FROM entries WHERE source_file = ?");
  const insert = db.prepare(`
    INSERT INTO entries (entry_key, source_file, file_index, entry_type, part_of_speech, title_orthography,
                         title_genitive, declension, gender, greek_word, main_notes, raw_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  for (const { senses, source_file: source, entry_key: key, ...fields } of data.entries) {
    if (hasEntry.get(key)) continue;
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
    place(
      senses.map(([, text]) => ({ sense_id: Number(insertSense.run(key, text).lastInsertRowid) })),
      senses.map(([depth]) => depth),
    );
    counts.entries++;
  }
}

function addHeaders() {
  const upsert = db.prepare(
    `INSERT INTO lewis_short_headers (entry_key, header) VALUES (?, ?)
     ON CONFLICT (entry_key) DO UPDATE SET header = excluded.header WHERE header <> excluded.header`,
  );
  for (const [key, header] of data.headers)
    if (hasEntry.get(key)) counts.headers += Number(upsert.run(key, header).changes);
}

db.exec("BEGIN");
try {
  editWords();
  rebuildOutlines();
  addEntries();
  addHeaders();
  db.exec(apply ? "COMMIT" : "ROLLBACK");
} catch (error) {
  db.exec("ROLLBACK");
  throw error;
}
db.close();

console.log(
  `0068: ${apply ? "" : "would "}correct ${counts.edits} words, remove ${counts.removed} rows, restore ${counts.inserted} ` +
    `headings, renumber ${counts.moved} definitions, add ${counts.entries} entries, set ${counts.headers} opening lines` +
    (skipped.length ? `; skipped (row count changed): ${skipped.join(", ")}` : ""),
);
