// Split words that Lewis & Short printed inside another word's entry.
//
// L&S sometimes folds a second word into the article of the first. The
// converter kept that as one row, so the two words share a key, a part of
// speech, a pronunciation and a set of learner definitions. Two cases:
//
//   A. Same spelling, different word: the pronoun `hĭc, haec, hoc` and the
//      adverb `hīc` ("here") were one row, `hic`. Split into `hic1` (pronoun)
//      and `hic2` (adverb), the numbered-homograph convention used elsewhere
//      (hicine1/hicine2, Achaeus1/Achaeus2). The adverb's senses (the printed
//      "Advv." block: Hāc, Hīc, In space, Of time) move to hic2; curated
//      definition 5 ("adverbial hic ...") and 4 ("of time, now ...") move with
//      them. Search and the word page already treat `hic[0-9]*` as the lemma.
//
//   B. Different spelling, no entry of its own: a sense that opens with its own
//      headword and part of speech ("Dĕcĭmum, adv. (like tertium ...), for the
//      tenth time") inside a related entry. Almost all of these also have a
//      standalone entry (citra, male, quantum ...); the ones that do not
//      (continuate, decimum, efflictim, neutro) get one. The article is copied,
//      not moved: the parent entry keeps its text, as it does for the adverbs
//      that already have entries.
//
// Pronunciations are not written here; 0014 (derived) rebuilds them for the
// renamed and new entries when run-all re-runs it at the end.
//
// Idempotent: A runs only while an entry keyed exactly `hic` exists; B only
// for embedded headwords that still have no entry.
//
// Usage (from the repo root):
//   node apps/api/db-fixes/0015-split-merged-entries.mjs            # report only
//   node apps/api/db-fixes/0015-split-merged-entries.mjs --apply    # write to lewis_short.db
//   ... --db /tmp/copy.db                                           # target a copy

import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const dbArg = args.indexOf("--db");
const file = dbArg >= 0 ? args[dbArg + 1] : fileURLToPath(new URL("../lewis_short.db", import.meta.url));
const db = new DatabaseSync(file);

const fold = (s) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z]/g, "");
const sortKey = (path) =>
  path
    .split(".")
    .map((n) => String(n).padStart(2, "0"))
    .join(".");
const log = [];
const MARKERS = { adv: "adverb", prep: "preposition", conj: "conjunction", interj: "interjection" };
const OPENING = /^([A-ZĀĒĪŌŪ][a-zāēīōūăĕĭŏŭȳ-]+)\s*(\([^)]{0,80}\))?\s*,\s*(adv|prep|conj|interj)\./;

db.exec("BEGIN");
try {
  splitHic();
  copyEmbeddedHeadwords();
  if (apply) db.exec("COMMIT");
  else db.exec("ROLLBACK");
} catch (error) {
  db.exec("ROLLBACK");
  throw error;
}
console.log(log.length ? log.join("\n") : "nothing to do");
if (log.length && !apply) console.log("\n(dry run; pass --apply to write)");

// ---------------------------------------------------------------- A: hic

function splitHic() {
  const pronoun = db.prepare("SELECT * FROM entries WHERE entry_key = 'hic'").get();
  if (!pronoun) return;

  // Find the printed "Advv." block by shape, not by sense_id.
  const senses = db.prepare("SELECT * FROM senses WHERE entry_key = 'hic' ORDER BY sort_key").all();
  const by = (path) => senses.find((s) => s.path === path);
  const advv = by("6");
  const hac = by("6.1");
  const hicAdv = by("6.1.1");
  if (
    !advv ||
    advv.sense_text !== "Advv." ||
    !hac?.sense_text.startsWith("Hāc,") ||
    !hicAdv?.sense_text.startsWith("Hīc (")
  ) {
    throw new Error("hic: the Advv. block is not where this fix expects it; aborting");
  }
  const moved = new Map(); // old path -> { path, parent: old path | null }
  const plan = [
    ["6.1", "1", null],
    ["6.1.1", "2", null],
    ["7", "2.1", "6.1.1"],
    ["7.1", "2.1.1", "7"],
    ["7.2", "2.1.2", "7"],
    ["8", "2.2", "6.1.1"],
    ["8.1", "2.2.1", "8"],
  ];
  for (const [oldPath, path, parent] of plan) {
    if (!by(oldPath)) throw new Error(`hic: sense ${oldPath} missing; aborting`);
    moved.set(oldPath, { path, parent });
  }
  // Nothing outside the plan may hang below the block.
  const planned = new Set([...moved.keys(), "6"]);
  const stray = senses.filter((s) => /^(6|7|8)(\.|$)/.test(s.path) && !planned.has(s.path));
  if (stray.length) throw new Error(`hic: unexpected senses under 6-8: ${stray.map((s) => s.path).join(", ")}`);

  log.push("hic: split into hic1 (pronoun) and hic2 (adverb)");

  db.prepare(
    `INSERT INTO entries (entry_key, source_file, file_index, entry_type, part_of_speech, title_orthography,
                          title_genitive, declension, gender, greek_word, main_notes, raw_json)
     VALUES ('hic2', ?, ?, 'main', 'adverb', 'Hīc', NULL, NULL, NULL, NULL, ?, ?)`,
  ).run(
    pronoun.source_file,
    pronoun.file_index,
    "hīc (old form heic; and with the interrog. part. ne, hicine), adv. loci",
    JSON.stringify({ entry_type: "main", key: "hic2", split_from: "hic", part_of_speech: "adverb" }),
  );

  const idOf = (oldPath) => by(oldPath).sense_id;
  const update = db.prepare(
    "UPDATE senses SET entry_key = 'hic2', parent_sense_id = ?, ordinal = ?, depth = ?, path = ?, sort_key = ? WHERE sense_id = ?",
  );
  for (const [oldPath, { path, parent }] of moved) {
    const segments = path.split(".");
    update.run(
      parent ? idOf(parent) : null,
      Number(segments.at(-1)),
      segments.length - 1,
      path,
      sortKey(path),
      idOf(oldPath),
    );
  }
  db.prepare("DELETE FROM senses WHERE sense_id = ?").run(advv.sense_id);

  // Curated definitions: ranks 4 (time) and 5 (adverbial hic) are the adverb.
  const defs = db
    .prepare("SELECT rank, definition, review_note FROM curated_definitions WHERE entry_key = 'hic' ORDER BY rank")
    .all();
  const rank4 = defs.find((d) => d.rank === 4);
  const rank5 = defs.find((d) => d.rank === 5);
  const insertDef = db.prepare(
    "INSERT INTO curated_definitions (entry_key, rank, definition, review_note) VALUES ('hic2', ?, ?, ?)",
  );
  if (rank5?.definition.startsWith("adverbial hic")) {
    insertDef.run(1, "here, in this place", rank5.review_note);
    insertDef.run(2, "hac, this way, on this side", rank5.review_note);
    db.prepare("DELETE FROM curated_definitions WHERE entry_key = 'hic' AND rank = 5").run();
  }
  if (rank4?.definition.startsWith("of time")) {
    insertDef.run(3, "of time, now, at this point, hereupon", rank4.review_note);
    db.prepare("DELETE FROM curated_definitions WHERE entry_key = 'hic' AND rank = 4").run();
  }

  // The pronoun's nominative is short (long only by position); the adverb is long.
  // Rename the pronoun to hic1: create the new key first (foreign keys), repoint
  // every table that references it, then drop the old row.
  db.prepare(
    `INSERT INTO entries (entry_key, source_file, file_index, entry_type, part_of_speech, title_orthography,
                          title_genitive, declension, gender, greek_word, main_notes, raw_json)
     SELECT 'hic1', source_file, file_index, entry_type, part_of_speech, 'hĭc', title_genitive, declension,
            gender, greek_word, main_notes, raw_json
     FROM entries WHERE entry_key = 'hic'`,
  ).run();
  db.prepare("DELETE FROM pronunciations WHERE entry_key = 'hic'").run();
  for (const table of [
    "senses",
    "entry_forms",
    "entry_extra",
    "curated_definitions",
    "curated_sentences",
    "curated_skips",
    "curated_tags",
  ]) {
    db.prepare(`UPDATE ${table} SET entry_key = 'hic1' WHERE entry_key = 'hic'`).run();
  }
  db.prepare("DELETE FROM entries WHERE entry_key = 'hic'").run();
}

// ------------------------------------------------- B: embedded headwords

function copyEmbeddedHeadwords() {
  const taken = new Set();
  for (const { entry_key } of db.prepare("SELECT entry_key FROM entries").all()) {
    taken.add(fold(entry_key.replace(/[0-9]+$/, "")));
  }
  const parents = db
    .prepare(
      `SELECT s.sense_id, s.entry_key, s.path, s.depth, s.sense_text, e.source_file, e.file_index
       FROM senses s JOIN entries e USING (entry_key)
       WHERE s.depth >= 1 AND s.sense_text IS NOT NULL ORDER BY s.entry_key, s.sort_key`,
    )
    .all();

  for (const row of parents) {
    const m = OPENING.exec(row.sense_text);
    if (!m) continue;
    if (/false read/i.test(row.sense_text.slice(0, 200))) continue;
    const word = fold(m[1]);
    if (!word || taken.has(word)) continue;
    taken.add(word);

    const headword = m[1].replace(/-/g, "");
    const pos = MARKERS[m[3]];
    log.push(`${word}: new ${pos} entry from ${row.entry_key} ${row.path}`);
    db.prepare(
      `INSERT INTO entries (entry_key, source_file, file_index, entry_type, part_of_speech, title_orthography,
                            title_genitive, declension, gender, greek_word, main_notes, raw_json)
       VALUES (?, ?, ?, 'main', ?, ?, NULL, NULL, NULL, NULL, ?, ?)`,
    ).run(
      word,
      row.source_file,
      row.file_index,
      pos,
      headword.toLowerCase(),
      `${headword.toLowerCase()}, ${m[3]}.`,
      JSON.stringify({ entry_type: "main", key: word, split_from: row.entry_key, part_of_speech: pos }),
    );

    const tree = db
      .prepare("SELECT * FROM senses WHERE entry_key = ? AND (path = ? OR path LIKE ?) ORDER BY sort_key")
      .all(row.entry_key, row.path, `${row.path}.%`);
    const newId = new Map();
    const insert = db.prepare(
      `INSERT INTO senses (entry_key, parent_sense_id, ordinal, depth, path, sort_key, sense_text)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const s of tree) {
      const path = s.path === row.path ? "1" : `1${s.path.slice(row.path.length)}`;
      const segments = path.split(".");
      const parent = s.parent_sense_id != null ? (newId.get(s.parent_sense_id) ?? null) : null;
      // The source glues some citations to the quotation ("…alunt,Plaut."); do not copy that into a new entry.
      const text = s.sense_text?.replace(/(\p{Ll}[,:;])(?=[A-Z][a-z]{1,5}\.)/gu, "$1 ");
      const { lastInsertRowid } = insert.run(
        word,
        parent,
        Number(segments.at(-1)),
        segments.length - 1,
        path,
        sortKey(path),
        text,
      );
      newId.set(s.sense_id, Number(lastInsertRowid));
    }
  }
}
