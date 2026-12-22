// db-fix 0064: repair the Lewis & Short text of every entry, found by comparing all of
// them with the Perseus TEI edition (PerseusDL/lexica, lat.ls.perseus-eng2.xml).
//
//   edits    words the import garbled: run together ("hewas"), short marks lost from y
//            ("Agyrinenses"), accents on Greek consonants, scan errors ("flaitering").
//            Each is [entry_key, before, after]; `before` carries enough of its context to
//            stand once in the entry. Corrections of scan errors that the Perseus text
//            shares were read one by one; only certain ones are here.
//   entries  small restorations that change an entry's list of definitions.
//   lines    entries with no definitions of their own, which left the page blank: the
//            whole article as printed ("bigrădum, δίβαθμον: duos habens gradus ...").
//            Participles are not here: 0052 points them to their verb.
//   headers  the opening line of the article, when it says more than the headword and its
//            endings: variant and irregular forms with their citations, or the start of
//            the first definition. Kept in the lewis_short_headers table.
//
//   ligatures  words whose æ was scanned as "oe" in italic print ("proetor", "Proeneste").
//
// Then rules that hold for every definition (`clean`): a space after punctuation, which the
// import dropped before a citation ("removal,Cic."), one space at a time, y with a short mark
// in Latin letters instead of a Cyrillic ў, and stray characters from the scan. An asterisk
// (Lewis & Short's mark for a word used once) printed before a definition but filed at
// the end of the one above goes back to its place.
//
// A second run changes nothing.
//
// Usage (from the repo root):
//   node apps/api/db-fixes/0064-lewis-short-full-scan.mjs            # report only
//   node apps/api/db-fixes/0064-lewis-short-full-scan.mjs --apply    # write
//   ... --db /tmp/copy.db

import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const dbArg = args.indexOf("--db");
const file = dbArg >= 0 ? args[dbArg + 1] : fileURLToPath(new URL("../lewis_short.db", import.meta.url));
const data = JSON.parse(readFileSync(new URL("./0064-lewis-short-full-scan.json", import.meta.url), "utf8"));

const ligatures = new Map(Object.entries(data.ligatures));

/** Repairs that hold for any Lewis & Short text. */
function clean(text) {
  return (
    text
      .replace(/[\p{L}\p{M}]+/gu, (word) => ligatures.get(word) ?? word)
      .replace(/ў/g, "y\u0306")
      .replace(/Ў/g, "Y\u0306")
      // Both quantities: "ā^", "Ā^", "ŏ_" are one vowel, long or short.
      .replace(/([āēīōūȳĀĒĪŌŪȲ])\^/gu, "$1\u0306")
      .replace(/([ăĕĭŏŭĂĔĬŎŬ])_/gu, (_, v) => `${v.normalize("NFD")[0]}\u0304\u0306`.normalize("NFC"))
      // An elided Greek vowel is marked with an apostrophe, not a breathing on the consonant.
      .replace(/([βγδζθκλμνπστφχψξ])\u0313/gu, "$1’")
      .replace(/M(?:ūll|uüll|üull|úll|ull)\./g, "Müll.")
      .replace(/<\*?>\s?|<\/?\s*$|<\/|(?<=[a-z])>/g, "")
      .replace(/\\/g, "")
      .replace(/←\s*$/, "")
      .replace(/←\s*/g, "—")
      .replace(/\b(Angl|Baumg)\.(?=[A-Z])/g, "$1.-")
      // Gellius: books 6 and 7 trade places in older editions, "Gell. 6 (7)".
      .replace(/\b([67]) \(\$3\)/g, (_, n) => `${n} (${13 - n})`)
      .replace(/,,/g, ",")
      .replace(/(?<=\p{L}\p{M}*)([,;:?!])(?=[\p{L}“‘])/gu, "$1 ")
      .replace(/(?<=[\d)\]’”.])([,;:])(?=[\p{L}“‘])/gu, "$1 ")
      .replace(/(?<=[\p{Ll}\p{M}\d)]\.)(?=\p{Lu}\p{Ll})/gu, " ")
      .replace(/(?<=[)\]]) *,(?=\p{L})/gu, ", ")
      .replace(/\s+/g, " ")
      .trim()
  );
}

const db = new DatabaseSync(file);
const hasEntry = db.prepare("SELECT 1 FROM entries WHERE entry_key = ?");
const sensesOf = db.prepare(
  "SELECT sense_id, depth, sort_key, sense_text FROM senses WHERE entry_key = ? ORDER BY sort_key",
);
const setText = db.prepare("UPDATE senses SET sense_text = ? WHERE sense_id = ?");
const removeSense = db.prepare("DELETE FROM senses WHERE sense_id = ?");
const insertSense = db.prepare(
  "INSERT INTO senses (entry_key, parent_sense_id, ordinal, depth, path, sort_key, sense_text) VALUES (?, NULL, ?, 0, ?, ?, ?)",
);
const counts = { edits: 0, missed: 0, restored: 0, lines: 0, stars: 0, cleaned: 0, headers: 0 };

function editWords() {
  for (const [key, before, after] of data.edits) {
    const row = sensesOf.all(key).find((r) => r.sense_text?.includes(before));
    if (!row) {
      counts.missed++;
      continue;
    }
    setText.run(
      row.sense_text.replace(before, () => after),
      row.sense_id,
    );
    counts.edits++;
  }
}

// Entries whose definitions are all top-level: rewrite the list.
function restoreEntries() {
  for (const { entry_key: key, before, after } of data.entries) {
    const rows = sensesOf.all(key);
    if (rows.length !== before.length || rows.some((r, i) => r.depth !== 0 || !r.sense_text.startsWith(before[i])))
      continue;
    for (const row of rows) removeSense.run(row.sense_id);
    after.forEach((text, i) => insertSense.run(key, i + 1, String(i + 1), String(i + 1).padStart(2, "0"), text));
    counts.restored++;
  }
}

function addLines() {
  for (const [key, text] of data.lines) {
    if (!hasEntry.get(key) || sensesOf.get(key)) continue;
    insertSense.run(key, 1, "1", "01", clean(text));
    counts.lines++;
  }
}

function cleanAll() {
  let previous = null; // the definition above, in the same entry
  const pending = new Map();
  for (const row of db
    .prepare("SELECT sense_id, entry_key, sense_text FROM senses ORDER BY entry_key, sort_key")
    .all()) {
    if (row.sense_text === null) continue;
    let text = clean(row.sense_text);
    if (previous?.star && previous.entry_key === row.entry_key) text = `* ${text.replace(/^\*\s*/, "")}`;
    const star = /[\s—]*\*$/.exec(text);
    if (star && text !== "*") {
      text = text.slice(0, star.index);
      counts.stars++;
    }
    previous = { entry_key: row.entry_key, star: Boolean(star) };
    if (text !== row.sense_text) pending.set(row.sense_id, text);
  }
  for (const [id, text] of pending) setText.run(text, id);
  counts.cleaned = pending.size;
}

function addHeaders() {
  db.exec(`CREATE TABLE IF NOT EXISTS lewis_short_headers (
    entry_key TEXT NOT NULL PRIMARY KEY REFERENCES entries (entry_key),
    header TEXT NOT NULL
  )`);
  const upsert = db.prepare(
    `INSERT INTO lewis_short_headers (entry_key, header) VALUES (?, ?)
     ON CONFLICT (entry_key) DO UPDATE SET header = excluded.header WHERE header <> excluded.header`,
  );
  for (const [key, header] of data.headers)
    if (hasEntry.get(key)) counts.headers += Number(upsert.run(key, clean(header)).changes);
}

db.exec("BEGIN");
try {
  editWords();
  restoreEntries();
  addLines();
  cleanAll();
  addHeaders();
  db.exec(apply ? "COMMIT" : "ROLLBACK");
} catch (error) {
  db.exec("ROLLBACK");
  throw error;
}
db.close();

console.log(
  `0064: ${apply ? "" : "would "}correct ${counts.edits} words, restore ${counts.restored} entries, give ${counts.lines} ` +
    `blank entries their printed text, clean ${counts.cleaned} definitions (${counts.stars} asterisks moved), ` +
    `add ${counts.headers} opening lines`,
);
