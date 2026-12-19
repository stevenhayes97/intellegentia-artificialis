// Repairs found by running the word page builder over every curated learner entry.
//
// 1. Nouns (0027-curated-nouns.tsv). Substantives that Lewis & Short files under
//    an adjective header (nuntius "messenger", philosophus, signifer, notarius, …)
//    or a first-declension common noun header the converter read as an adjective
//    (accola, caelicola, lamina) become nouns with hand-read fields. Nouns whose
//    fields hold article text or a wrong genitive (collegium, filum, plaustrum,
//    …) get the right ones. Mixed 2nd/4th-declension nouns (domus, pinus, penus)
//    get declension 4 to match their first genitive.
//
// 2. Relabels (RELABEL below). Verbs filed as nouns or adjectives (desquamo,
//    impetrio, consaepio), ordinals filed as nouns (vicesimus, tricesimus), and
//    particles filed as adjectives (quamquam, etiamtum, deinceps, praesto, secus,
//    amen) and cardinal numerals filed as adjectives get their label; noun fields are cleared and main_notes gets the
//    header back where the parser needs one.
//
// 3. Participle headers (HEADERS below) with a parenthesis before "a, um"
//    (anfractus, impuratus, subnixus) get it moved after the endings.
//
// 4. Adjective fields (ADJECTIVES below) for curated third-declension and -fer
//    adjectives whose header 0004 cannot read (dē-gĕner, is; pervĭgĭl, is;
//    mortĭferor …).
//
// 5. Mechanical repairs on every row:
//    - "_" (Lewis & Short's mark for a common syllable: să_crum) is removed from
//      title_orthography and main_notes; it broke table building for
//      sacramentum, salebra, sacro, …
//    - A conjugation digit glued to the next word ("carpo, psi, ptum, 3cf.")
//      gets its comma back so parseVerbHeader() reads it.
//    - "as -servo", "circum -fŏdĭo", "ĭn -aequālis" at the start of main_notes,
//      and "centum -vĭri" in title_orthography, lose the space before the hyphen.
//
// Then 0026 (for the relabelled verbs), 0007 (unlabelled rows whose header is
// now readable), 0004 (adjective headers) and 0014
// (pronunciations) are re-run. Only rows that still differ are touched, so a
// second run changes nothing.
//
// Usage (from the repo root):
//   node apps/api/db-fixes/0027-curated-scan-repairs.mjs            # report only
//   node apps/api/db-fixes/0027-curated-scan-repairs.mjs --apply    # write
//   ... --db /tmp/copy.db

import { spawnSync } from "node:child_process";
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
const nouns = [];
for (const line of readFileSync(resolve(here, "0027-curated-nouns.tsv"), "utf8").split("\n")) {
  if (!line.trim() || line.startsWith("#") || line.startsWith("entry_key")) continue;
  const [key, orthography, genitive, gender, declension] = line.split("\t").map((s) => s?.trim() ?? "");
  nouns.push({
    key,
    orthography: orthography || null,
    genitive: genitive || null,
    gender: gender || null,
    declension: declension ? Number(declension) : null,
  });
}

/** entry_key → label, with main_notes to set (`notes`) when the header must be restored. */
const RELABEL = [
  // "no" + sense 1 "Perf., ātum, 1, …": 0026 (re-run below) moves the rest of the header back.
  { key: "desquamo", target: "verb", notes: "dē-squāmo, no" },
  { key: "impetrio", target: "verb", notes: "impĕtrĭo, no" },
  { key: "consaepio", target: "verb", notes: "con-saepĭo, no perf., saeptum, 4, v. a." },
  { key: "vicesimus", target: "adjective", notes: "vīcēsĭmus, a, um, num. ord. adj. [viginti]" },
  { key: "tricesimus", target: "adjective", notes: "trīcēsĭmus, a, um, num. ord. adj. [triginta]" },
  // Verb headers labelled as participles; readable once the digit or the rest of the header is back.
  { key: "exculco", target: "verb" },
  { key: "salio1", target: "verb" },
  { key: "quamquam", target: "conjunction" },
  { key: "etiamtum", target: "adverb" },
  { key: "deinceps", target: "adverb" },
  { key: "praesto1", target: "adverb" },
  { key: "secus2", target: "adverb" },
  { key: "amen", target: "adverb" },
  // Cardinal numerals filed as adjectives; the other cardinals are already "numeral" (0020).
  ...["quattuor", "quinque1", "sex", "tredecim", "quattuordecim", "septendecim", "sexaginta", "viginti"].map((key) => ({
    key,
    target: "numeral",
  })),
];

/**
 * Participle headers with a parenthesis between the lemma and "a, um", which
 * parseAdjectiveHeader() cannot read: the parenthesis moves after the endings.
 */
const HEADERS = [
  { key: "anfractus1", from: "anfractus (not amfr-), a, um,", to: "anfractus, a, um (not amfr-)," },
  { key: "impuratus", from: "impūrātus (inp-), a, um,", to: "impūrātus, a, um (inp-)," },
  { key: "subnixus", from: "sub-nixus (-nīsus), a, um,", to: "sub-nixus, a, um (-nīsus)," },
];

/** Third-declension and -fer adjectives: fields in the shape 0004 writes. */
const ADJECTIVES = [
  { key: "degener", orthography: "dē-gĕner", genitive: "ĕris", declension: 3 },
  { key: "pervigil", orthography: "pervĭgĭl", genitive: "ĭlis", declension: 3 },
  { key: "anceps", orthography: "anceps", genitive: "cĭpĭtis", declension: 3 },
  { key: "bipes", orthography: "bĭpēs", genitive: "ĕdis", declension: 3 },
  { key: "deterior", orthography: "dētĕrĭor", genitive: "ōris", declension: 3 },
  { key: "mortifer", orthography: "mortĭfer", genitive: "fĕra, fĕrum", declension: 1 },
  { key: "pestifer", orthography: "pestĭfer", genitive: "fĕra, fĕrum", declension: 1 },
];

const PREFIX_SPACE = /^([\p{L}\p{M}]{1,8}) -(?=[\p{L}\p{M}])/u;
const GLUED_DIGIT = /^([^(]*?, [1-4])(?=[\p{L}])/u;
/** main_notes with the mechanical repairs of step 5 applied. */
function cleanNotes(notes) {
  if (!notes) return notes;
  let out = notes.replace(/_/g, "");
  if (PREFIX_SPACE.test(out)) out = out.replace(PREFIX_SPACE, "$1-");
  if (GLUED_DIGIT.test(out)) out = out.replace(GLUED_DIGIT, "$1, ");
  return out;
}

const db = new DatabaseSync(databaseFile, { readOnly: !apply });
const sel = db.prepare(
  "SELECT entry_key, part_of_speech, title_orthography, title_genitive, gender, declension, main_notes FROM entries WHERE entry_key = ?",
);
const pending = [];
const num = (v) => (v == null ? null : Number(v));

for (const n of nouns) {
  const row = sel.get(n.key);
  if (!row) {
    console.log(`  missing   ${n.key}`);
    continue;
  }
  const same =
    row.part_of_speech === "noun" &&
    (row.title_orthography ?? null) === n.orthography &&
    (row.title_genitive ?? null) === n.genitive &&
    (row.gender ?? null) === n.gender &&
    num(row.declension) === n.declension;
  if (same) continue;
  console.log(
    `  noun      ${n.key}: ${row.part_of_speech ?? "∅"} | ${row.title_orthography ?? "∅"}, ${row.title_genitive ?? "∅"}, ` +
      `${row.gender ?? "∅"}, ${row.declension ?? "∅"} → ${n.orthography}, ${n.genitive ?? "∅"}, ${n.gender ?? "∅"}, ${n.declension ?? "∅"}`,
  );
  pending.push({ kind: "noun", ...n });
}

for (const r of RELABEL) {
  const row = sel.get(r.key);
  if (!row) {
    console.log(`  missing   ${r.key}`);
    continue;
  }
  if (row.part_of_speech === r.target) continue;
  console.log(`  relabel   ${r.key}: ${row.part_of_speech ?? "∅"} → ${r.target}${r.notes ? ` | ${r.notes}` : ""}`);
  pending.push({ kind: "relabel", ...r, mainNotes: r.notes ?? cleanNotes(row.main_notes) });
}

for (const a of ADJECTIVES) {
  const row = sel.get(a.key);
  if (!row) {
    console.log(`  missing   ${a.key}`);
    continue;
  }
  if (
    row.title_orthography === a.orthography &&
    row.title_genitive === a.genitive &&
    num(row.declension) === a.declension
  )
    continue;
  console.log(`  adjective ${a.key}: → ${a.orthography}, ${a.genitive}, ${a.declension}`);
  pending.push({ kind: "adjective", ...a });
}

for (const h of HEADERS) {
  const row = sel.get(h.key);
  if (!row?.main_notes?.startsWith(h.from)) continue;
  console.log(`  header    ${h.key}: ${h.from} → ${h.to}`);
  pending.push({ kind: "header", key: h.key, mainNotes: h.to + row.main_notes.slice(h.from.length) });
}

// Mechanical repairs.
const mechanical = [];
// Rows set by hand above already have clean fields; the snapshot below would overwrite them.
const handled = new Set(pending.map((p) => p.key));
for (const row of db.prepare("SELECT entry_key, title_orthography, main_notes FROM entries").all()) {
  if (handled.has(row.entry_key)) continue;
  let orthography = row.title_orthography;
  let notes = row.main_notes;
  if (orthography?.includes("_")) orthography = orthography.replace(/_/g, "");
  if (orthography && / -(?=[\p{L}\p{M}])/u.test(orthography))
    orthography = orthography.replace(/ -(?=[\p{L}\p{M}])/gu, "-");
  notes = cleanNotes(notes);
  if (orthography !== row.title_orthography || notes !== row.main_notes) {
    mechanical.push({ key: row.entry_key, orthography, notes, before: row });
  }
}
console.log(`  mechanical: ${mechanical.length} rows (underscore marks, glued digits, "prefix -word" spacing)`);
for (const m of mechanical.filter((m) => m.notes !== m.before.main_notes && /[1-4], /.test(m.notes)).slice(0, 8)) {
  console.log(`    ${m.key}: ${m.notes.slice(0, 60)}`);
}
console.log(`rows to repair: ${pending.length + mechanical.length}`);

if (!apply) {
  console.log("dry run; pass --apply to write");
  process.exit(0);
}

const setNoun = db.prepare(`
  UPDATE entries SET part_of_speech = 'noun', title_orthography = ?, title_genitive = ?, gender = ?, declension = ?
  WHERE entry_key = ?`);
const relabel = db.prepare(`
  UPDATE entries
  SET part_of_speech = ?, title_orthography = NULL, title_genitive = NULL, gender = NULL, declension = NULL, main_notes = ?
  WHERE entry_key = ?`);
const setAdjective = db.prepare(`
  UPDATE entries SET title_orthography = ?, title_genitive = ?, declension = ?, gender = NULL
  WHERE entry_key = ?`);
const setNotes = db.prepare(`UPDATE entries SET main_notes = ? WHERE entry_key = ?`);
const setMechanical = db.prepare(`UPDATE entries SET title_orthography = ?, main_notes = ? WHERE entry_key = ?`);

db.exec("BEGIN");
let changed = 0;
for (const p of pending) {
  if (p.kind === "noun")
    changed += Number(setNoun.run(p.orthography, p.genitive, p.gender, p.declension, p.key).changes);
  else if (p.kind === "relabel") changed += Number(relabel.run(p.target, p.mainNotes, p.key).changes);
  else if (p.kind === "header") changed += Number(setNotes.run(p.mainNotes, p.key).changes);
  else changed += Number(setAdjective.run(p.orthography, p.genitive, p.declension, p.key).changes);
}
for (const m of mechanical) changed += Number(setMechanical.run(m.orthography, m.notes, m.key).changes);
db.exec("COMMIT");
db.close();
console.log(`updated ${changed} rows in ${databaseFile}`);

if (changed > 0) {
  for (const fix of [
    "0026-rejoin-no-perfect-headers.mjs",
    "0007-unlabelled-part-of-speech.mjs",
    "0004-adjective-headers.mjs",
    "0014-pronunciations.mjs",
  ]) {
    const script = fileURLToPath(new URL(`./${fix}`, import.meta.url));
    const result = spawnSync(process.execPath, ["--no-warnings", script, "--apply", "--db", databaseFile], {
      encoding: "utf8",
    });
    if (result.status !== 0) {
      console.error(`${fix} failed:\n${result.stdout}${result.stderr}`);
      process.exit(result.status ?? 1);
    }
    console.log(`re-ran ${fix}: ${result.stdout.trim().split("\n").pop()}`);
  }
}
